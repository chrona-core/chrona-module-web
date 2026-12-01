import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import type { createBrowserAuth } from "./browser-auth";

type Options = {
  apiKey?: string;
  browserAuth: Pick<Awaited<ReturnType<typeof createBrowserAuth>>, "passwordSet" | "authenticate" | "isSameOrigin">;
  isExempt?: (path: string, method: string) => boolean;
};
export function apiKeyAuth({ apiKey, browserAuth, isExempt }: Options): MiddlewareHandler {
  return async (context, next) => {
    if (context.req.method === "OPTIONS" || isExempt?.(context.req.path, context.req.method)) return next();
    const provided = Buffer.from(context.req.header("authorization") ?? ""), expected = Buffer.from(`Bearer ${apiKey}`);
    if (apiKey && provided.length === expected.length && timingSafeEqual(provided, expected)) return next();
    if (browserAuth.authenticate(context.req.raw)) {
      if (!browserAuth.isSameOrigin(context.req.raw)) return context.json({ error: "Same-origin request required" }, 403);
      return next();
    }
    if (!apiKey && !browserAuth.passwordSet()) return context.json({ error: "Web authentication is not configured" }, 503);
    return context.json({ error: "Unauthorized" }, 401);
  };
}
