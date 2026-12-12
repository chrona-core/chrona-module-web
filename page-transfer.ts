import { z } from "zod";

type Args = { action: "read" | "write"; ref: string; name?: string; mime?: string };
const offer = z.strictObject({ port: z.number().int().min(1).max(65535), token: z.string().regex(/^[0-9a-f]{64}$/) });
const filename = z.string().min(1).max(200).refine(value => !/[\/\\\p{Cc}]/u.test(value));
const media = /^[\w.+-]+\/[\w.+-]+$/;
const inlineMedia = /^(?:image\/(?:png|jpeg|gif|webp)|text\/plain(?:; charset=utf-8)?)$/i;
const code = (status: number, value: string) => Response.json({ code: value }, { status });

export async function transferPageFile(request: Request, module: string, grant: (args: Args) => Promise<unknown>) {
  const url = new URL(request.url), ref = url.searchParams.get("ref") ?? "";
  if (!ref.startsWith(`${module}/`) || ref.length > 4096 || /[\\\p{Cc}]/u.test(ref) || ref.split("/").some(part => !part || part === "." || part === "..")) {
    return code(400, "invalid");
  }
  const upload = request.method === "POST";
  const name = upload ? filename.safeParse(url.searchParams.get("name")) : undefined;
  const mime = request.headers.get("content-type") ?? "application/octet-stream";
  if (upload && (!name?.success || mime.length > 100 || !media.test(mime) || !request.body)) return code(400, "invalid");
  const args: Args = upload ? { action: "write", ref, name: name!.data!, mime } : { action: "read", ref };
  const parsed = offer.safeParse(await grant(args));
  if (!parsed.success) throw new Error("File transfer tool returned an invalid grant");
  const { port, token } = parsed.data;
  const headers = new Headers({ authorization: `Bearer ${token}` });
  const range = request.headers.get("range");
  if (!upload && range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range) && range.length <= 80) headers.set("range", range);
  const length = request.headers.get("content-length");
  if (upload && length !== null) headers.set("content-length", length);
  const result = await fetch(`http://127.0.0.1:${port}/file`, {
    method: request.method, headers, body: request.body, redirect: "error", proxy: "", signal: request.signal,
  });
  const output = new Headers({ "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'" });
  const type = result.headers.get("content-type") ?? "application/octet-stream";
  if (upload || !result.ok) {
    if (!/^application\/json\b/.test(type)) {
      await result.body?.cancel();
      if (result.status === 413) return code(413, "too_large");
      return code(result.ok ? 502 : result.status, "file_transfer_failed");
    }
    output.set("content-type", "application/json");
  } else {
    const inline = !url.searchParams.has("download") && inlineMedia.test(type);
    output.set("content-type", inline ? type : "application/octet-stream");
    if (!inline) {
      const disposition = result.headers.get("content-disposition");
      output.set("content-disposition", disposition?.startsWith("attachment;") ? disposition : "attachment");
    }
    for (const header of ["content-length", "content-range", "accept-ranges"]) {
      const value = result.headers.get(header);
      if (value !== null) output.set(header, value);
    }
  }
  return new Response(result.body, { status: result.status, headers: output });
}
