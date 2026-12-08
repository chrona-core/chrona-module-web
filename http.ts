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
  return (await createWebHttp(options)).handle;
}

export async function createWebHttp(options: Parameters<typeof createWebRequestHandler>[0]) {
  const remoteRequests = new WeakMap<Request, string>();
  const auth = await createBrowserAuth({ ...options, remoteOrigin: request => remoteRequests.get(request) });
  const app = new Hono<{ Bindings: ServerBindings }>();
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
  const handle = (request: Request, env?: ServerBindings) => app.fetch(request, env);
  let remote: { origin: string; server: Bun.Server<undefined> } | undefined;
  return {
    handle,
    closeRemote() {
      remote?.server.stop(true);
      remote = undefined;
    },
    openRemote(origin: string, cloudflare = false) {
      const url = new URL(origin);
      const tailscale = /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(url.hostname) && ["", "8443", "10000"].includes(url.port);
      const accessHost = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z][a-z0-9-]*$/.test(url.hostname) && !url.port;
      if (origin !== url.origin || url.protocol !== "https:" || !(cloudflare ? accessHost : tailscale)) {
        throw new Error("Expected a supported Device Access HTTPS origin");
      }
      if (!auth.passwordSet()) throw new Error("Set a Chrona Web password before enabling public access");
      if (remote && remote.origin !== origin) throw new Error("Another remote Web origin is already configured");
      if (remote) return remote.server.port!;
      const server = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 30, maxRequestBodySize: 21 * 1024 * 1024,
        fetch(request, socket) {
          const { pathname } = new URL(request.url);
          if (request.headers.get("x-forwarded-host") !== url.host || request.headers.get("x-forwarded-proto") !== "https") {
            return new Response(null, { status: 421 });
          }
          if (pathname.startsWith("/api/") && !pathname.startsWith("/api/web/") ||
            pathname === "/api/web/auth/setup" || pathname === "/api/web/auth/setup-link") {
            return new Response(null, { status: 404 });
          }
          const headers = new Headers(request.headers);
          headers.delete("authorization");
          const incoming = new Request(request, { headers });
          remoteRequests.set(incoming, origin);
          return handle(incoming, { server: socket });
        },
      });
      remote = { origin, server };
      return server.port!;
    },
  };
}
