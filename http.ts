import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { createBrowserAuth } from "./browser-auth";
import { apiKeyAuth } from "./browser-auth-middleware";
import type { ServerBindings } from "./request-peer";

const configurationSchema = z.object({
  apiKey: z.string().min(1).optional(), publicUrl: z.string().url().optional(), requireSetupLink: z.boolean().optional(),
}).strict();
export async function readWebHostConfiguration(dataDir: string) {
  let text: string;
  try { text = await readFile(join(dataDir, "web-host.json"), "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    console.error(JSON.stringify({ component: "web", event: "host_configuration_absent", error: "web-host.json is absent; proxied password setup requires a configured bootstrap key" }));
    return {};
  }
  return configurationSchema.parse(JSON.parse(text));
}
export async function createWebRequestHandler(options: {
  dataDir: string; apiKey?: string; publicUrl?: string; requireSetupLink?: boolean; serve: (request: Request) => Promise<Response>;
  bootstrap?: () => Promise<Record<string, unknown>>;
}) {
  const auth = await createBrowserAuth(options), app = new Hono<{ Bindings: ServerBindings }>();
  app.route("/api/web/auth", auth.router);
  app.get("/api/web/bootstrap", async context => {
    context.header("Cache-Control", "no-store");
    if (!auth.isSameOrigin(context.req.raw)) return context.json({ error: "Same-origin request required" }, 403);
    const authStatus = auth.status(context);
    if (!authStatus.authenticated) return context.json({ authenticated: false, authStatus });
    return context.json({ ...await options.bootstrap?.(), authenticated: true, authStatus });
  });
  app.use("/api/web/*", apiKeyAuth({ apiKey: options.apiKey, browserAuth: auth }));
  app.all("*", context => options.serve(context.req.raw));
  return (request: Request, env?: ServerBindings) => app.fetch(request, env);
}
