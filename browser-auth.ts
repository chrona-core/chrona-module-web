import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie } from "hono/cookie";
import { parse } from "hono/utils/cookie";
import { z } from "zod";
import { BrowserAuthError, createBrowserAuthStore, SESSION_MAX_AGE_SECONDS } from "./browser-auth-store";
import { hasLoopbackPeer, isLoopbackPeer, type ServerBindings } from "./request-peer";

const COOKIE_NAME = "chrona_session";
const SETUP_COOKIE = "chrona_setup";
const setupToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const setupReceipt = z.object({ digest: z.string().regex(/^[a-f0-9]{64}$/), expiresAt: z.number().int() }).strict();
const digest = (token: string) => createHash("sha256").update(token).digest();
const MAX_BODY_BYTES = 4096;
const passwordSchema = z.string().min(10).max(256);
const passwordInput = z.object({ password: passwordSchema }).strict();
const changeInput = passwordInput.extend({ currentPassword: passwordSchema }).strict();
const operationSchemas = { setup: passwordInput, login: passwordInput, password: changeInput };
type AuthContext = Context<{ Bindings: ServerBindings }>;

/** Cookie authority uses an explicitly configured public origin or the direct URL, never CORS or forwarding headers. */
function isBrowserAuthSameOrigin(request: Request, publicOrigin?: string) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin"), expected = publicOrigin ?? new URL(request.url).origin;
  if (origin !== null && origin !== expected) return false;
  const referer = request.headers.get("referer");
  if (!referer) return true; // Non-browser clients may omit browser provenance headers.
  try { return new URL(referer).origin === expected; } catch { return false; }
}
function setupAuthorized(c: AuthContext, apiKey: string | undefined) {
  if (!apiKey) {
    if (["forwarded", "x-forwarded-for", "x-real-ip"].some(header => c.req.raw.headers.has(header))) return false;
    const hostname = new URL(c.req.url).hostname.replace(/^\[|\]$/g, "");
    return (hostname === "localhost" || isLoopbackPeer(hostname)) && hasLoopbackPeer(c.env, c.req.raw);
  }
  const provided = Buffer.from(c.req.header("authorization") ?? ""), expected = Buffer.from(`Bearer ${apiKey}`);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
function sessionToken(c: AuthContext) { return getCookie(c, COOKIE_NAME); }
function cookie(c: AuthContext, token: string, clear = false, publicOrigin?: string) {
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true, sameSite: "Strict", path: "/", secure: new URL(publicOrigin ?? c.req.url).protocol === "https:",
    maxAge: clear ? 0 : SESSION_MAX_AGE_SECONDS,
    ...(clear ? { expires: new Date(0) } : {}),
  });
}
/** Count the stream too: Content-Length alone is not a trustworthy input bound. */
async function input(c: AuthContext) {
  if (c.req.header("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") return null;
  const reader = c.req.raw.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); return "too_large"; }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; } catch { return null; }
}
function createAttemptLimiter(now: () => number) {
  const windowMs = 5 * 60_000;
  let start = now();
  const attempts = new Map<string, number>();
  return (c: AuthContext, path: string) => {
    const at = now();
    if (at - start >= windowMs) { start = at; attempts.clear(); }
    const peer = c.env?.server?.requestIP?.(c.req.raw)?.address ?? "unknown";
    const key = `${path}:${peer}`, count = attempts.get(key) ?? 0;
    if (count >= 10) return false;
    // Cap memory independently of the store's bounded password-verification queue.
    if (!count && attempts.size >= 4096) attempts.delete(attempts.keys().next().value!);
    attempts.set(key, count + 1);
    return true;
  };
}

/**
 * Mount router at /api/web/auth before this application's authentication middleware.
 * State lives in this application's <dataDir>/secrets/browser-auth/state.json.
 * apiKey is used only for first setup; now is an optional clock for isolated expiry/rate-limit tests.
 * Mutations return {ok:true}; errors return {error:string} with 400/401/403/409/413/429.
 */
export async function createBrowserAuth(options: { dataDir: string; apiKey?: string; publicUrl?: string; requireSetupLink?: boolean; remoteOrigin?: (request: Request) => string | undefined; now?: () => number }) {
  const publicOrigin = options.publicUrl ? new URL(options.publicUrl).origin : undefined;
  const originFor = (request: Request) => options.remoteOrigin?.(request) ?? publicOrigin;
  const isSameOrigin = (request: Request) => isBrowserAuthSameOrigin(request, originFor(request));
  const now = options.now ?? Date.now, store = await createBrowserAuthStore(options.dataDir, now);
  const router = new Hono<{ Bindings: ServerBindings }>(), allowAttempt = createAttemptLimiter(now);
  const receiptPath = join(options.dataDir, "web-setup.json");
  let setupGrant: { digest: Buffer; expiresAt: number } | undefined;
  const grantedSetup = (c: AuthContext) => {
    const token = setupToken.safeParse(getCookie(c, SETUP_COOKIE));
    return !!(setupGrant && setupGrant.expiresAt > now() && token.success && timingSafeEqual(setupGrant.digest, digest(token.data)));
  };
  const canSetup = (c: AuthContext) => grantedSetup(c) || (!options.requireSetupLink && setupAuthorized(c, options.apiKey));
  const setupCookie = (c: AuthContext, token: string, maxAge: number) => setCookie(c, SETUP_COOKIE, token, {
    httpOnly: true, sameSite: "Strict", path: "/api/web", secure: new URL(publicOrigin ?? c.req.url).protocol === "https:", maxAge,
  });
  router.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (!isSameOrigin(c.req.raw)) return c.json({ error: "Same-origin request required" }, 403);
    await next();
  });
  router.use("*", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: c => c.json({ error: "Authentication request is too large" }, 413) }));
  const status = (c: AuthContext) => ({
    passwordSet: store.passwordSet(), authenticated: store.authenticated(sessionToken(c)),
    canSetup: !store.passwordSet() && canSetup(c),
    ...(options.requireSetupLink ? { requiresSetupLink: true } : {}),
  });
  router.get("/status", c => c.json(status(c)));
  router.post("/setup-link", async c => {
    if (store.passwordSet()) return c.json({ error: "A browser password is already configured" }, 409);
    if (!allowAttempt(c, "setup-link")) return c.json({ error: "Too many setup attempts" }, 429);
    const value = await input(c);
    if (value === "too_large") return c.json({ error: "Authentication request is too large" }, 413);
    const token = z.object({ token: setupToken }).strict().safeParse(value);
    if (!token.success) return c.json({ error: "Invalid setup link" }, 400);
    const invalid = () => c.json({ error: "Setup link is expired or already used" }, 403);
    try {
      if (store.passwordSet()) return c.json({ error: "A browser password is already configured" }, 409);
      const receipt = setupReceipt.parse(JSON.parse(readFileSync(receiptPath, "utf8")));
      if (receipt.expiresAt <= now() || !timingSafeEqual(Buffer.from(receipt.digest, "hex"), digest(token.data.token))) return invalid();
      unlinkSync(receiptPath);
      const grant = randomBytes(32).toString("base64url");
      setupGrant = { digest: digest(grant), expiresAt: now() + 15 * 60_000 };
      setupCookie(c, grant, 15 * 60);
      return c.json({ ok: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return invalid();
      console.error(JSON.stringify({ component: "web-auth", event: "setup_link_failed", reason: error instanceof Error ? error.name : "unknown" }));
      return c.json({ error: "Unable to verify setup link" }, 500);
    }
  });
  router.post("/logout", async c => {
    try { await store.logout(sessionToken(c)); }
    catch (error) { if (error instanceof BrowserAuthError) return c.json({ error: error.message }, error.status); throw error; }
    cookie(c, "", true, originFor(c.req.raw));
    return c.json({ ok: true });
  });
  for (const operation of ["setup", "login", "password"] as const) router.post(`/${operation}`, async c => {
    if (operation === "setup" && !canSetup(c)) return c.json({ error: "Owner setup authorization required" }, 403);
    if (operation === "password" && !store.authenticated(sessionToken(c))) return c.json({ error: "Password session required" }, 401);
    const value = await input(c);
    if (value === "too_large") return c.json({ error: "Authentication request is too large" }, 413);
    const parsed = operationSchemas[operation].safeParse(value);
    if (!parsed.success) return c.json({ error: "Expected a JSON password between 10 and 256 characters" }, 400);
    if (!allowAttempt(c, operation)) { c.header("Retry-After", "300"); return c.json({ error: "Too many authentication attempts; try again later" }, 429); }
    try {
      let token: string;
      if (operation === "setup") {
        if (!canSetup(c)) return c.json({ error: "Owner setup authorization required" }, 403);
        token = await store.setup(parsed.data.password);
        setupGrant = undefined;
      } else if (operation === "login") token = await store.login(parsed.data.password);
      else token = await store.change(sessionToken(c), (parsed.data as z.infer<typeof changeInput>).currentPassword, parsed.data.password);
      cookie(c, token, false, originFor(c.req.raw));
      if (operation === "setup" && getCookie(c, SETUP_COOKIE)) setupCookie(c, "", 0);
      return c.json({ ok: true });
    } catch (error) {
      if (error instanceof BrowserAuthError) return c.json({ error: error.message }, error.status);
      throw error;
    }
  });
  return {
    router,
    status,
    isSameOrigin,
    passwordSet: store.passwordSet,
    authenticate: (request: Request) => store.authenticated(parse(request.headers.get("cookie") ?? "", COOKIE_NAME)[COOKIE_NAME]),
  };
}
