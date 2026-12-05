import { createHash } from "node:crypto";
import { z } from "zod";

type Inspect = (args: Record<string, unknown>) => Promise<unknown>;
const selection = z.strictObject({ providerId: z.string().min(1).max(150), path: z.string().min(1).max(4096), baseDir: z.string().min(1).max(4096).optional(), action: z.enum(["stat", "list"]) });
const offer = z.object({ data: z.object({ port: z.number().int().min(1).max(65535), ref: z.uuid() }) });
const file = z.object({ kind: z.enum(["image", "text", "binary"]), path: z.string(), name: z.string(), size: z.number().int().nonnegative(), revision: z.string().max(160), mime: z.string() });
const directory = z.object({ kind: z.literal("directory"), path: z.string(), name: z.string() });
const allowedMime = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|svg\+xml)|text\/plain(?:; charset=utf-8)?|application\/octet-stream)$/i;
const safeHeaders = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "referrer-policy": "no-referrer" };
const owner = (request: Request) => createHash("sha256").update(JSON.stringify([request.headers.get("cookie"), request.headers.get("authorization")])).digest("hex");

export function createFilePreview(inspect: Inspect) {
  const links = new Map<string, { identity: string; expires: number; input: z.infer<typeof selection>; file: z.infer<typeof file> }>();
  async function provider(input: z.infer<typeof selection>, request: Request, revision?: string) {
    const { providerId, ...args } = input;
    const range = request.headers.get("range");
    if (range !== null && range.length > 80) return Response.json({ code: "invalid" }, { status: 400 });
    let result: unknown;
    try {
      result = await inspect({ providerId, query: "preview", version: 1,
        args: revision === undefined ? args : { ...args, action: "content", revision, ...(range !== null && { range }) } });
    } catch (error) {
      if (error instanceof Error && error.message.includes("does not support this inspection query")) {
        return Response.json({ code: "provider_upgrade_required" }, { status: 503 });
      }
      throw error;
    }
    const { data } = offer.parse(result);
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
      const response = await provider(input, request);
      if (!response.ok) return failure(response);
      const data = await response.json();
      if (input.action === "list") return Response.json(data, { headers: safeHeaders });
      const entry = z.union([file, directory]).parse(data);
      if (entry.kind === "directory" || entry.kind === "binary") return Response.json(entry, { headers: safeHeaders });
      const now = Date.now();
      for (const [ref, link] of links) if (link.expires <= now) links.delete(ref);
      if (links.size >= 256) return Response.json({ code: "capacity" }, { status: 429, headers: safeHeaders });
      const ref = crypto.randomUUID();
      links.set(ref, { identity: owner(request), expires: now + 120_000, input: { ...input, path: entry.path, baseDir: undefined }, file: entry });
      return Response.json({ ...entry, url: `/api/web/file-preview/${ref}` }, { headers: safeHeaders });
    },
    async content(request: Request, ref: string) {
      const link = links.get(ref);
      if (!link || link.identity !== owner(request) || link.expires <= Date.now()) return Response.json({ code: "preview_expired" }, { status: 404, headers: safeHeaders });
      const response = await provider(link.input, request, link.file.revision);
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
