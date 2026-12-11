import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

type Inspect = (args: { providerId: string; query: string; version: number; args: Record<string, unknown> }) => Promise<unknown>;
type Providers = (args: { id: string }) => Promise<unknown>;
const id = z.string().min(1).max(150);
const runSelection = z.strictObject({ id, runId: id });
const selection = z.strictObject({ providerId: id, path: z.string().min(1).max(4096), baseDir: z.string().min(1).max(4096).optional(),
  action: z.enum(["stat", "list"]), run: runSelection.optional() });
const providerEntries = z.object({ items: z.array(z.object({ id, inspections: z.array(z.object({ query: z.string(), version: z.number(), scope: z.string() })).optional() })) });
type RunInspect = (selection: z.infer<typeof runSelection> & { providerId: string; preview: Record<string, unknown> }) => Promise<unknown>;
const legacyOffer = z.object({ data: z.object({ port: z.number().int().min(1).max(65535), ref: z.uuid() }) });
const transferOffer = z.object({ data: z.object({ port: z.number().int().min(1).max(65535) }) });
const file = z.object({ kind: z.enum(["image", "text", "binary"]), path: z.string(), name: z.string(), size: z.number().int().nonnegative(), revision: z.string().max(160), mime: z.string() });
const directory = z.object({ kind: z.literal("directory"), path: z.string(), name: z.string() });
const allowedMime = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|svg\+xml)|text\/plain(?:; charset=utf-8)?|application\/octet-stream)$/i;
const safeHeaders = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "referrer-policy": "no-referrer" };
const owner = (request: Request) => createHash("sha256").update(JSON.stringify([request.headers.get("cookie"), request.headers.get("authorization")])).digest("hex");

export function createFilePreview(inspect: Inspect, providers: Providers, inspectRun?: RunInspect) {
  const links = new Map<string, { identity: string; expires: number; input: z.infer<typeof selection>; file: z.infer<typeof file>; version: number; scope: "provider" | "run" }>();
  async function provider(input: z.infer<typeof selection>, request: Request, scope: "provider" | "run", version: number, revision?: string) {
    const { providerId, run, baseDir, ...args } = input;
    const range = request.headers.get("range");
    if (range !== null && range.length > 80) return Response.json({ code: "invalid" }, { status: 400 });
    const token = version === 2 ? randomBytes(32).toString("hex") : undefined;
    const preview = { ...args, ...(scope === "provider" && baseDir && { baseDir }),
      ...(revision !== undefined && { action: "content", revision, ...(range !== null && { range }) }), ...(token && { token }) };
    let result: unknown;
    if (scope === "run") {
      if (!run || !inspectRun) return Response.json({ code: "forbidden" }, { status: 403 });
      result = await inspectRun({ ...run, providerId, preview });
    } else result = await inspect({ providerId, query: "preview", version, args: preview });
    if (version === 2) {
      const { data } = transferOffer.parse(result);
      return fetch(`http://127.0.0.1:${data.port}/file`, { headers: { authorization: `Bearer ${token}` }, redirect: "error", signal: request.signal, proxy: "" });
    }
    const { data } = legacyOffer.parse(result);
    return fetch(`http://127.0.0.1:${data.port}/${data.ref}`, { redirect: "error", signal: request.signal, proxy: "" });
  }
  async function failure(response: Response) {
    const raw: unknown = await response.json().catch(() => null);
    const code = z.object({ code: z.enum(["invalid", "forbidden", "not_found", "conflict", "capacity", "provider_offline", "directory_restricted", "permission_denied", "provider_upgrade_required"]) }).safeParse(raw);
    const fallback: Record<number, string> = { 400: "invalid", 401: "provider_auth", 403: "forbidden", 404: "provider_upgrade_required", 409: "conflict", 429: "capacity" };
    return Response.json({ code: code.success ? code.data.code : fallback[response.status] ?? "unavailable" }, { status: response.status, headers: safeHeaders });
  }
  return {
    async open(request: Request) {
      const input = selection.parse(await request.json());
      const declaration = providerEntries.parse(await providers({ id: input.providerId }));
      const inspections = declaration.items.find(item => item.id === input.providerId)?.inspections ?? [];
      const supports = (version: number, scope: "provider" | "run") => inspections.some(item => item.query === "preview" && item.scope === scope && item.version === version);
      const scope = supports(2, "run") ? "run" : "provider";
      const version = scope === "run" || supports(2, "provider") ? 2 : supports(1, "provider") ? 1 : 0;
      if (!version) return Response.json({ code: "provider_upgrade_required" }, { status: 503, headers: safeHeaders });
      const response = await provider(input, request, scope, version);
      if (!response.ok) return failure(response);
      const data = await response.json();
      if (input.action === "list") return Response.json(data, { headers: safeHeaders });
      const entry = z.union([file, directory]).parse(data);
      if (entry.kind === "directory" || entry.kind === "binary") return Response.json(entry, { headers: safeHeaders });
      const now = Date.now();
      for (const [ref, link] of links) if (link.expires <= now) links.delete(ref);
      if (links.size >= 256) return Response.json({ code: "capacity" }, { status: 429, headers: safeHeaders });
      const ref = crypto.randomUUID();
      links.set(ref, { identity: owner(request), expires: now + 120_000, input: { ...input, path: entry.path, baseDir: undefined }, file: entry, version, scope });
      return Response.json({ ...entry, url: `/api/web/file-preview/${ref}` }, { headers: safeHeaders });
    },
    async content(request: Request, ref: string) {
      const link = links.get(ref);
      if (!link || link.identity !== owner(request) || link.expires <= Date.now()) return Response.json({ code: "preview_expired" }, { status: 404, headers: safeHeaders });
      const response = await provider(link.input, request, link.scope, link.version, link.file.revision);
      if (response.status === 416) return new Response(null, { status: 416, headers: { ...safeHeaders, 'content-range': response.headers.get('content-range') ?? '' } });
      if (!response.ok) return failure(response);
      const mime = response.headers.get("content-type") ?? "";
      if (!allowedMime.test(mime)) {
        await response.body?.cancel();
        return Response.json({ code: "invalid" }, { status: 502, headers: safeHeaders });
      }
      const headers = new Headers(safeHeaders);
      headers.set("content-type", mime);
      for (const name of ["content-length", "content-range", "accept-ranges"]) {
        const value = response.headers.get(name);
        if (value) headers.set(name, value);
      }
      return new Response(response.body, { status: response.status, headers });
    },
  };
}
