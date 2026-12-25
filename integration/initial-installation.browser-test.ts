import { Database } from "bun:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sqliteRuntimeLockPath } from "../../Chrona/packages/db/src/sqlite-runtime-lock";
import { moduleInstallResultSchema } from "../../Chrona/packages/contracts/src/steward/module-lifecycle";
import { moduleMaterialDigest, snapshotModuleMaterial } from "../../Chrona/packages/kernel/src/modules/module-artifacts";
import { expect, test, viewports } from "../browser-test.fixture";
import { createInitialInstallationInstance } from "./initial-installation.fixture";

type Module = { id: string; name: string; activeHash: string | null; status: string };
type Approval = { id: string; moduleId: string; action: string; status: string };
type Note = { note: string; activations: number; pid: number };

test("[CLI-009] [WEB-002] a link issued by offline Setup expires, can be reissued, and signs into Web once", async ({ page }) => {
  test.skip(process.platform === "win32", "The CLI fixture uses POSIX signals");
  const hostKey = "synthetic-host-key", webKey = "synthetic-web-key";
  const hostAuthorization = { authorization: `Bearer ${hostKey}` };
  const instance = await createInitialInstallationInstance("chrona-setup-link-", undefined, hostKey);
  const api = `${instance.origin}/api/web/auth`, modules = `${instance.origin}/api/web/modules`;
  try {
    const ready = () => expect.poll(async () => {
      try { return (await page.request.get(`${instance.origin}/ready`, { headers: hostAuthorization, timeout: 500 })).status(); }
      catch { return 0; }
    }, { timeout: 10_000 }).toBe(200);
    await instance.prepareReleases();
    const empty = instance.start();
    await ready();
    expect((await instance.get("/ready")).status).toBe(401);
    expect((await empty.stop()).code).toBe(0);
    const pending = moduleInstallResultSchema.parse(await instance.admin("install", "web"));
    await instance.admin("approve", pending.approvalId!);
    const web = moduleInstallResultSchema.parse(await instance.admin("install", "web", "--request-key", pending.requestKey));
    expect(web.status).toBe("installed");
    const data = join(instance.dataDir, "platform", "data", web.moduleId!);
    await mkdir(data, { recursive: true, mode: 0o700 });
    await writeFile(join(data, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true, apiKey: webKey }), { mode: 0o600 });
    await instance.prepareSetup();
    const issue = async () => {
      const server = instance.start("setup", "--login-link");
      await ready();
      await expect.poll(async () => (await page.request.get(`${api}/status`)).status()).toBe(200);
      const issued = await server.setupLink;
      if (!issued) throw new Error((await server.result).stderr);
      const link = new URL(issued);
      expect((await page.request.get(modules, { headers: hostAuthorization })).status()).toBe(401);
      expect((await page.request.get(modules, { headers: { authorization: `Bearer ${webKey}` } })).status()).toBe(200);
      const token = new URLSearchParams(link.hash.slice(1)).get("setup");
      expect(token?.length).toBeGreaterThan(0);
      return { server, link, token, reuse: () => page.request.post(`${api}/setup-link`, { data: { token } }) };
    };
    const expired = await issue();
    const receiptPath = join(data, "web-setup.json");
    const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
    await writeFile(receiptPath, JSON.stringify({ ...receipt, expiresAt: Date.now() - 1 }), { mode: 0o600 });
    expect((await expired.reuse()).status()).toBe(403);
    await page.goto(expired.link.href);
    await expect(page.getByText("chrona setup --login-link", { exact: true })).toBeVisible();
    const stopped = await expired.server.stop();
    expect(stopped.code, stopped.stderr).toBe(0);
    expect(stopped.stdout).toContain("链接 15 分钟内有效");
    const valid = await issue();
    expect(valid.token === expired.token).toBe(false);
    await page.goto("about:blank");
    await page.goto(valid.link.href);
    await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
    expect((await valid.reuse()).status()).toBe(403);
    await page.getByLabel("New password", { exact: true }).fill("synthetic-setup-link-password");
    await page.getByLabel("Confirm new password", { exact: true }).fill("synthetic-setup-link-password");
    await page.getByRole("button", { name: "Set password and sign in" }).click();
    await expect.poll(async () => (await page.request.get(`${api}/status`)).json()).toMatchObject({ authenticated: true });
    expect((await page.request.get(modules)).status()).toBe(200);
    expect((await valid.reuse()).status()).toBe(409);
    await page.goto(`${instance.origin}/settings/providers`);
    await expect(page.getByRole("heading", { name: "Model providers", exact: true })).toBeVisible();
    const next = await valid.server.stop();
    expect(next.code, next.stderr).toBe(0);
    const rejected = await instance.cli("setup", "--login-link");
    expect(rejected.code).toBe(1);
    expect(rejected.stderr).toContain("首次登录链接不能用于重置密码");
  } finally { await instance.dispose(); }
});

test("[CLI-009] [STORE-004] interactive Setup omits retired modules from the installed list and Store catalog", async ({ page }) => {
  test.skip(process.platform === "win32", "The CLI fixture uses POSIX signals and a pseudo-terminal");
  test.setTimeout(100_000);
  const instance = await createInitialInstallationInstance("chrona-retired-apps-");
  try {
    await instance.prepareReleases({ chat: resolve(import.meta.dir, "../../release/chat"), store: resolve(import.meta.dir, "../../release/store") });
    await instance.prepareSetup();
    const server = instance.startInteractiveSetup([["将安装 Web 与应用商店以启动浏览器向导 [Y/n]", "y"]]);
    const issued = await server.setupLink;
    if (!issued) throw new Error((await server.result).output);
    const link = new URL(issued);
    expect(link.pathname).toBe("/onboarding");
    await page.goto(issued);
    await page.getByLabel("New password", { exact: true }).fill("synthetic-retirement-password");
    await page.getByLabel("Confirm new password", { exact: true }).fill("synthetic-retirement-password");
    await page.getByRole("button", { name: "Set password and sign in" }).click();
    const api = `${instance.origin}/api/web`;
    await expect.poll(async () => (await page.request.get(`${api}/auth/status`)).json()).toMatchObject({ authenticated: true });
    const modules = await page.request.get(`${api}/modules`);
    expect(modules.ok()).toBe(true);
    expect((await modules.json() as Module[]).map(row => [row.name, row.status]).sort()).toEqual([["store", "active"], ["web", "active"]]);
    const catalog = await page.request.get(`${api}/onboarding/catalog`);
    expect(catalog.ok()).toBe(true);
    const { items } = await catalog.json() as { items: { name: string }[] };
    const names = items.map(item => item.name);
    expect(names).toContain("chat");
    expect(names).not.toContain("events");
    expect(names).not.toContain("memory-local");
    const stopped = await server.stop();
    expect(stopped.code, stopped.output).toBe(0);
  } finally { await instance.dispose(); }
});

test("[WEB-082] [WEB-066] [STORE-027] [STORE-017] [DIRECT-001] [DIRECT-002] first sign-in configures a direct model and receives a Chat reply", async ({ page }, info) => {
  test.skip(process.platform === "win32", "The CLI fixture uses POSIX signals");
  test.setTimeout(120_000);
  const instance = await createInitialInstallationInstance("chrona-direct-first-run-", 1);
  const requests: { model: string; messages: { role: string; content: string }[] }[] = [];
  const releaseStream = Promise.withResolvers<void>();
  const model = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    if (new URL(request.url).pathname !== "/v1/chat/completions") return new Response(null, { status: 404 });
    if (request.headers.get("authorization") !== "Bearer synthetic-direct-key") return new Response(null, { status: 401 });
    const input = await request.json() as typeof requests[number];
    if (input.messages.at(-1)?.content === "Reply with OK.") return Response.json({ choices: [{ message: { content: "OK" } }] });
    requests.push(input);
    const text = ["A reply from the direct provider.", "A second reply from the direct provider."][requests.length - 1];
    if (requests.length === 1) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({ async start(controller) {
        const chunk = (value: string) => controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: value } }] })}\n\n`));
        chunk('A reply from');
        await releaseStream.promise;
        chunk(' the direct provider.');
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    }
    return Response.json({ choices: [{ message: { content: text } }],
      usage: { prompt_tokens: 10, completion_tokens: 8 } });
  } });
  try {
    await instance.prepareReleases(Object.fromEntries(["store", "chat", "direct", "pi", "files", "notify", "remind"].map(name =>
      [name, resolve(import.meta.dir, `../../release/${name}`)])));
    await instance.prepareSetup();
    const releaseHash = async (name: string) => moduleMaterialDigest(await snapshotModuleMaterial(join(instance.root, "external"), name, { verifyTree: true }));
    const [webHash, storeHash] = await Promise.all([releaseHash("web"), releaseHash("store")]);
    const setup = instance.startInteractiveSetup([["将安装 Web 与应用商店以启动浏览器向导 [Y/n]", "y"]]);
    const issued = await setup.setupLink;
    if (!issued) throw new Error((await setup.result).output);
    const link = new URL(issued);
    expect(link.pathname).toBe("/onboarding");
    const stopped = await setup.stop();
    expect(stopped.code, stopped.output).toBe(0);
    const installed = await instance.admin<Module[]>("modules");
    expect(installed.map(({ name, status, activeHash }) => ({ name, status, activeHash })).sort((a, b) => a.name.localeCompare(b.name)))
      .toEqual([{ name: "store", status: "active", activeHash: storeHash }, { name: "web", status: "active", activeHash: webHash }]);
    const db = new Database(join(instance.dataDir, "chrona.db"), { readonly: true });
    try {
      const receipts = db.query<{ package: string; hash: string; status: string }, []>(`SELECT i.package, i.hash, i.status
        FROM ModuleInstallationHead h JOIN ModuleInstallation i ON i.id = h.installationId ORDER BY i.package`).all();
      expect(receipts).toEqual([{ package: "store", hash: storeHash, status: "installed" }, { package: "web", hash: webHash, status: "installed" }]);
    } finally { db.close(); }
    for (const hash of [webHash, storeHash]) {
      expect(moduleMaterialDigest(await snapshotModuleMaterial(join(instance.dataDir, "platform"), `store/${hash}`, { verifyTree: true }))).toBe(hash);
    }

    const server = instance.start();
    const api = `${instance.origin}/api/web`;
    await expect.poll(async () => { try { return (await instance.get("/api/web/auth/status")).status; } catch { return 0; } }).toBe(200);
    await page.goto(link.href);
    await page.getByLabel("New password", { exact: true }).fill("synthetic-direct-password");
    await page.getByLabel("Confirm new password", { exact: true }).fill("synthetic-direct-password");
    await page.getByRole("button", { name: "Set password and sign in" }).click();
    await expect.poll(async () => (await page.request.get(`${api}/auth/status`)).json()).toMatchObject({ authenticated: true });
    const modules = await page.request.get(`${api}/modules`);
    expect(modules.ok()).toBe(true);
    expect((await modules.json() as Module[]).map(({ name, status, activeHash }) => ({ name, status, activeHash })).sort((a, b) => a.name.localeCompare(b.name)))
      .toEqual([{ name: "store", status: "active", activeHash: storeHash }, { name: "web", status: "active", activeHash: webHash }]);
    await page.goto(`${instance.origin}/onboarding`);
    await expect(page.getByRole("heading", { name: "1. Choose how to connect to a model" })).toBeVisible();
    await expect(page.locator('.chrona-page-title-group .ui-badge')).toHaveText('1 / 3');

    for (const provider of ["Antigravity", "Codex", "Direct", "Pi", "Remote"]) await expect(page.getByText(provider, { exact: true })).toBeVisible();
    await expect(page.getByText("Requires an OpenAI-compatible endpoint, API key, and model ID.")).toBeVisible();
    await page.screenshot({ path: info.outputPath('onboarding.png') });
    await page.getByRole("button", { name: "Set up later" }).click();
    await page.waitForURL("**/apps");
    await page.goto(`${instance.origin}/onboarding`);
    await expect(page.getByText("Setup skipped", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reopen setup" }).click();
    const directProvider = page.getByRole("checkbox", { name: /^(Direct|直连模型)$/ });
    const piProvider = page.getByRole("checkbox", { name: "Pi" });
    await directProvider.check();
    await piProvider.check();
    await expect(directProvider).toBeChecked();
    await piProvider.uncheck();
    await page.getByRole("button", { name: "Install Chat and selected apps" }).click();
    await expect(page.getByRole("heading", { name: "2. Install and activate apps" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(2, { timeout: 35_000 });
    await page.reload();
    await expect(page.getByRole("heading", { name: "2. Install and activate apps" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Details" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Details" }).first().click();
    for (let count = 2; count > 0; count--) {
      await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(count);
      await page.getByRole("button", { name: "Approve", exact: true }).first().click();
    }
    await page.getByRole("button", { name: "Continue to model setup" }).click();
    const heading = page.getByRole("heading", { name: "3. Configure your model and start chatting" });
    await expect(heading).toBeVisible();
    const guide = page.getByRole("region", { name: "3. Configure your model and start chatting" });
    await expect(guide.getByLabel("API Key")).toBeVisible();
    const keyInput = guide.getByLabel("API Key");
    const initialField = await keyInput.getAttribute("data-settings-secret-field");
    await keyInput.fill("synthetic-wrong-key");
    await guide.getByLabel("Model ID").fill("fixture-model");
    await guide.getByLabel("Base URL").fill(new URL("/v1", model.url).href);
    await guide.getByRole("button", { name: "Save", exact: true }).click();
    await expect(guide.getByText("Saved.", { exact: true })).toBeVisible();
    await guide.getByRole("button", { name: "Test connection" }).click();
    await expect(guide.getByText("The model service rejected authentication. Check the API key and model permissions.")).toBeVisible();
    await expect(keyInput).not.toHaveAttribute("data-settings-secret-field", initialField!);
    await expect(guide.getByLabel("Base URL")).toBeDisabled();
    await guide.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(guide.getByLabel("Base URL")).toBeEnabled();
    await keyInput.fill("synthetic-direct-key");
    await guide.getByRole("button", { name: "Save", exact: true }).click();
    await expect(guide.getByText("Saved.", { exact: true })).toBeVisible();
    await guide.getByRole("button", { name: "Test connection" }).click();
    await expect(guide.getByText("Model connection verified")).toBeVisible();
    for (const language of ["en", "zh-CN"]) {
      for (const theme of ["light", "dark"]) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem("chrona.web.language", language);
          localStorage.setItem("chrona.theme", theme);
        }, { language, theme });
        await page.reload();
        await expect(page.getByRole("heading", { name: language === "en" ? "3. Configure your model and start chatting" : "3. 配置模型并开始对话" })).toBeVisible();
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
          if (language === "zh-CN" && theme === "dark" && viewport.width === 390) {
            await page.screenshot({ path: info.outputPath("onboarding-390-dark-zh.png") });
          }
        }
      }
    }
    const onboardingRoute = "**/api/web/onboarding";
    const providersRoute = "**/api/web/providers";
    const progressResponse = await page.request.get(new URL("/api/web/onboarding", page.url()).href);
    const providersResponse = await page.request.get(new URL("/api/web/providers", page.url()).href);
    expect(progressResponse.ok()).toBe(true);
    expect(providersResponse.ok()).toBe(true);
    const progress = await progressResponse.json();
    const dashboard = await providersResponse.json();
    const submitted: string[] = [];
    page.on("request", request => { if (/onboarding\/(install|selected)$/.test(request.url())) submitted.push(request.url()); });
    await test.step("[WEB-066] A fresh wizard checks the installed apps before opening Direct", async () => {
      const fresh = { status: "incomplete", step: "select", selected: [], preferred: null };
      expect((await page.request.post(api + "/onboarding", { data: fresh })).ok()).toBe(true);
      await page.reload();
      await expect(page.getByLabel("API Key")).toBeVisible();
      await page.getByRole("link", { name: "模型", exact: true }).click();
      await expect(page).toHaveURL(`${instance.origin}/settings/providers`);
      const catalog = "**/api/web/onboarding/catalog", release = Promise.withResolvers<void>();
      await page.route(catalog, async route => {
        const result = await (await route.fetch()).json();
        result.items.find((item: Module) => item.name === "direct").approvalId = "pending";
        await release.promise;
        await route.fulfill({ json: result });
      });
      await page.route("**/api/web/approvals", route => route.fulfill({ json: [
        { id: "pending", action: "activate_module", title: "Review Direct", createdAt: new Date().toISOString() },
      ] }));
      try {
        await page.goBack();
        await expect(page.getByText("加载中……", { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "稍后设置" })).toBeVisible();
        await expect(directProvider).toHaveCount(0);
        await expect(page.getByLabel("API Key")).toHaveCount(0);
        release.resolve();
        await expect(page.getByText("Review Direct")).toBeVisible();
        await expect(page.getByLabel("API Key")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "继续配置模型" })).toHaveCount(0);
      } finally {
        release.resolve();
        await page.unroute(catalog);
        await page.unroute("**/api/web/approvals");
      }
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem("chrona.web.language", language);
          localStorage.setItem("chrona.theme", theme);
        }, { language, theme });
        await page.reload();
        await expect(page.getByRole("heading", { name: language === "en" ? "Connect a model" : "连接模型" })).toBeVisible();
        await expect(page.getByLabel("API Key")).toBeVisible();
        await expect(directProvider).toHaveCount(0);
        await expect(page.getByRole("button", { name: language === "en" ? "Next, choose apps" : "下一步，选择应用" })).toBeDisabled();
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
          if (language === "zh-CN" && theme === "dark" && viewport.width === 390) await page.screenshot({ path: info.outputPath("preinstalled.png") });
        }
      }
      expect(submitted).toEqual([]);
      expect(await (await page.request.get(api + "/onboarding")).json()).toEqual(fresh);
      await page.getByRole("button", { name: "选择其他提供方" }).click();
      await expect(directProvider).toBeChecked();
      await directProvider.uncheck();
      await expect(piProvider).toBeEnabled();
      expect((await page.request.post(api + "/onboarding", { data: progress })).ok()).toBe(true);
    });
    let codexRegistered = false;
    await page.route(onboardingRoute, route => route.fulfill({ json: { ...progress, selected: ["direct", "codex"] } }));
    await page.route(providersRoute, route => {
      if (!codexRegistered) return route.fulfill({ json: dashboard });
      const registered = structuredClone(dashboard);
      const host = registered.hosts.find((item: { drivers: { id: string }[] }) => item.drivers.some(driver => driver.id === "direct"));
      expect(host).toBeDefined();
      host.drivers.push({ ...host.drivers.find((driver: { id: string }) => driver.id === "direct"), id: "codex", name: "Codex", moduleName: "codex" });
      return route.fulfill({ json: registered });
    });
    await page.reload();
    await expect(page.getByLabel("API Key")).toBeVisible();
    await expect(page.getByText("等待提供方注册", { exact: true })).toBeVisible();
    await expect(page.getByText("Codex", { exact: true })).toBeVisible();
    codexRegistered = true;
    await page.getByRole("button", { name: "配置 Codex", exact: true }).click({ timeout: 12_000 });
    await expect(page.getByRole("button", { name: "配置 Direct model API", exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "新对话默认" })).toHaveText(/Direct/);
    await page.unroute(onboardingRoute);
    await page.unroute(providersRoute);
    await page.reload();
    const next = page.getByRole("button", { name: "下一步，选择应用" });
    await expect(next).toBeDisabled();
    await page.getByRole("button", { name: "测试连接", exact: true }).click();
    const chat = (await instance.admin<Module[]>("modules")).find(module => module.name === "chat")!;
    const chatUrl = api + "/modules/" + chat.id + "/settings";
    const readChat = async () => (await page.request.get(chatUrl)).json();
    const changeChat = (values: Record<string, string>, base: unknown) => page.request.post(chatUrl, { data: { action: "write", values, base } });
    const policy = { channelToolMode: "selected", channelTools: "files.read" };
    const original = await readChat();
    const configured = await changeChat(policy, original.base);
    expect(configured.ok(), await configured.text()).toBe(true);
    expect((await changeChat({ channelToolMode: "none" }, original.base)).status()).toBe(409);
    await expect.poll(async () => (await readChat()).view.values.channelToolMode).toBe("selected");
    await next.click();
    const remind = page.getByRole("checkbox", { name: "提醒" });
    const notify = page.getByRole("checkbox", { name: "通知" });
    await expect(remind).not.toBeChecked();
    const settings = await readChat();
    expect(settings.view.values).toEqual({ ...policy, defaultProvider: "direct" });
    const current = async () => (await (await page.request.get(api + "/generations/current")).json()).generation.baseline;
    const before = await current();
    expect((await changeChat({ defaultProvider: "direct" }, settings.base)).ok()).toBe(true);
    expect(await current()).toBe(before);
    await page.getByRole("button", { name: "工作与学习" }).click();
    await expect(notify).toBeChecked();
    await expect(notify).toBeDisabled();
    await remind.uncheck();
    await expect(notify).not.toBeChecked();
    await page.getByRole("button", { name: "跳过并进入 Chat" }).click();
    await page.waitForURL("**/chat");
    expect(submitted).toEqual([]);
    await page.locator(".chat-composer textarea").fill("Hello from onboarding");
    await page.getByRole("button", { name: "发送", exact: true }).click();
    await expect(page.getByText('A reply from', { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.locator('.chat-composer textarea').fill('A second turn');
    await page.getByRole('button', { name: '排到下一轮', exact: true }).click();
    await expect(page.locator('.chat-queue-text')).toContainText('A second turn');
    expect(requests).toHaveLength(1);
    releaseStream.resolve();
    await expect(page.getByText('A second reply from the direct provider.', { exact: true })).toBeVisible({ timeout: 20_000 });
    const thread = page.locator('.chat-thread');
    const text = await thread.innerText();
    expect(text.indexOf('A reply from the direct provider.')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('A second turn')).toBeGreaterThan(text.indexOf('A reply from the direct provider.'));
    expect(text.indexOf('A second reply from the direct provider.')).toBeGreaterThan(text.indexOf('A second turn'));
    expect(requests).toHaveLength(2);
    expect(requests[1]?.messages).toEqual(expect.arrayContaining([{ role: "user", content: "Hello from onboarding" }, { role: "assistant", content: "A reply from the direct provider." }]));
    expect(requests.map(request => request.model)).toEqual(Array(2).fill("fixture-model"));
    // Resume a saved recommendation step and confirm a batch, then leave before the worker runs.
    const resume = await page.request.post(api + "/onboarding", { data: { ...progress, step: "recommend", status: "incomplete" } });
    expect(resume.ok()).toBe(true);
    await page.goto(instance.origin + "/onboarding");
    await page.getByRole("button", { name: "工作与学习" }).click();
    await expect(notify).toBeChecked();
    await page.getByRole("button", { name: "确认安装并进入 Chat" }).click();
    await page.waitForURL("**/chat");
    expect(submitted).toHaveLength(1);
    const readQueue = async () => (await (await page.request.get(api + "/onboarding/catalog")).json()).items
      .filter((item: Module) => ["files", "notify", "remind"].includes(item.name))
      .map((item: { name: string; queue?: string; status: string }) => [item.name, item.queue ?? item.status]);
    await expect.poll(readQueue, { timeout: 35000 }).toEqual([["files", "pending_approval"], ["notify", "pending_approval"], ["remind", "waiting"]]);
    const { stderr, code } = await server.stop();
    expect(code, stderr).toBe(0);
    const restarted = instance.start();
    await expect.poll(async () => {
      try { return (await page.request.get(api + "/auth/status")).status(); } catch { return 0; }
    }, { timeout: 10000 }).toBe(200);
    const catalogAfterRestart = (await (await page.request.get(api + "/onboarding/catalog")).json()).items;
    for (const [name, decision] of [["files", "approve"], ["notify", "deny"]]) {
      const approval = catalogAfterRestart.find((item: Module) => item.name === name).approvalId;
      expect(approval).toBeTruthy();
      const resolved = await page.request.post(api + "/approvals/" + approval + "/resolve", { data: { decision } });
      expect(resolved.ok()).toBe(true);
    }
    // The default kernel wake budget allows one delivery per module per minute, even across restarts.
    await expect.poll(readQueue, { timeout: 75000, intervals: [1000, 5000] }).toEqual([["files", "installed"], ["notify", "rejected"], ["remind", "blocked"]]);
    expect(submitted).toHaveLength(1);
    expect((await restarted.stop()).code).toBe(0);
  } finally { releaseStream.resolve(); model.stop(true); await instance.dispose(); }
});

test("[WEB-017] [WEB-076] [WEB-080] [WEB-081] [JOURNEY-008] E01 installs approved applications and restores access through the CLI", async ({ page, context }, info) => {
  test.skip(process.platform === "win32", "The existing CLI signal checks and offline Bun launcher require POSIX");
  test.setTimeout(120_000);
  const instance = await createInitialInstallationInstance();
  const start = async () => {
    const server = instance.start();
    await expect.poll(async () => {
      try { return await (await instance.get("/ready")).json(); }
      catch (error) { return String(error); }
    }, { timeout: 10_000 }).toEqual({ status: "ready" });
    expect(instance.lock()).toMatchObject({ state: "live", pid: server.pid });
    return server;
  };
  const stop = async (server: Awaited<ReturnType<typeof start>>) => {
    const { code, stdout, stderr } = await server.stop();
    expect(code, `${stdout}\n${stderr}`).toBe(0);
    expect(stdout).toContain('"event":"shutdown complete"');
    expect(instance.lock().state).toBe("missing");
    instance.portReleased();
  };
  const install = async (name: string, key?: string) => moduleInstallResultSchema.parse(
    await instance.admin("install", name, ...(key ? ["--request-key", key] : [])),
  );
  const authStatus = () => instance.get("/api/web/auth/status");
  const readNote = async () => {
    const response = await page.request.post(`${instance.origin}/api/web/call`, { data: { target: "example-notes.read-note" }, timeout: 5_000 });
    expect(response.ok(), await response.text()).toBe(true);
    return await response.json() as Note;
  };
  const pageUrl = `${instance.origin}/p/example-notes/notes`;
  const password = "synthetic-e01-note-password";
  const setViewport = async (viewport: typeof viewports[number]) => {
    await page.setViewportSize(viewport);
    await page.goto(pageUrl);
  };

  try {
    await test.step("Start the CLI in an empty directory", async () => {
      expect(await readdir(instance.root)).toEqual([]);
      const server = await start();
      const health = await instance.get("/health");
      expect(health.status).toBe(200);
      expect(await health.json()).toMatchObject({ status: "ok", server: "chrona-hono", provider: { available: false } });
      expect((await instance.get("/")).status).toBe(404);
      expect(await instance.admin("modules")).toEqual([]);
      await stop(server);
    });

    const { web, example, setupToken } = await test.step("Approve privileged Web material and install the example app", async () => {
      const hashes = await instance.prepareReleases();
      const installed = async (name: keyof typeof hashes) => {
        const pending = await install(name);
        expect(pending).toMatchObject({ package: name, hash: hashes[name], status: "pending_approval", error: null,
          moduleId: expect.any(String), approvalId: expect.any(String) });
        expect(await install(name, pending.requestKey)).toEqual(pending);
        const approvals = await instance.admin<Approval[]>("approvals");
        expect(approvals).toEqual([expect.objectContaining({ id: pending.approvalId, moduleId: pending.moduleId, action: "activate_module", status: "open" })]);
        const modules = await instance.admin<Module[]>("modules");
        expect(modules.find(module => module.name === name)).toMatchObject({ id: pending.moduleId, activeHash: null });
        expect(await instance.admin<Approval>("approve", pending.approvalId!)).toMatchObject({ id: pending.approvalId, status: "approved" });
        const receipt = await install(name, pending.requestKey);
        expect(receipt).toEqual({ ...pending, status: "installed", approvalId: null });
        expect(await install(name, pending.requestKey)).toEqual(receipt);
        expect(await instance.admin("approvals")).toEqual([]);
        return receipt;
      };
      const web = await installed("web");
      const example = await install("example-notes");
      expect(example).toMatchObject({ package: "example-notes", hash: hashes["example-notes"], status: "installed",
        error: null, moduleId: expect.any(String), approvalId: null });
      const data = join(instance.dataDir, "platform", "data", web.moduleId!);
      await mkdir(data, { recursive: true, mode: 0o700 });
      await writeFile(join(data, "web-host.json"), JSON.stringify({ publicUrl: instance.origin, requireSetupLink: true }), { mode: 0o600 });
      const setupToken = randomBytes(32).toString("base64url");
      await writeFile(join(data, "web-setup.json"), JSON.stringify({ digest: createHash("sha256").update(setupToken).digest("hex"),
        expiresAt: Date.now() + 15 * 60_000 }), { mode: 0o600 });
      return { web, example, setupToken };
    });
    const running = await start();
    const saved = await test.step("Open the registered page and save the note at all three viewports", async () => {
      await expect.poll(async () => (await authStatus()).status, { timeout: 10_000 }).toBe(200);
      expect(await (await authStatus()).json()).toMatchObject({ passwordSet: false, authenticated: false, requiresSetupLink: true });
      expect((await instance.get("/api/web/pages")).status).toBe(503);
      await page.setViewportSize(viewports[0]);
      await page.goto(`${instance.origin}/#setup=${setupToken}`);
      await expect(page.getByRole("heading", { name: "Set sign-in password" })).toBeVisible();
      await page.getByLabel("New password", { exact: true }).fill(password);
      await page.getByLabel("Confirm new password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Set password and sign in" }).click();
      await expect.poll(async () => (await page.request.get(`${instance.origin}/api/web/auth/status`)).json()).toMatchObject({ authenticated: true });
      const registration = await page.request.get(`${instance.origin}/api/web/pages/example-notes/notes`);
      expect(registration.ok(), await registration.text()).toBe(true);
      expect(await registration.json()).toMatchObject({ module: "example-notes", moduleId: example.moduleId, hash: example.hash, title: "Example notes" });
      for (const viewport of viewports) {
        await setViewport(viewport);
        await expect(page.getByRole("heading", { name: "Personal note" })).toBeVisible();
        const note = `Offline note at ${viewport.width}×${viewport.height}`;
        await page.getByRole("textbox", { name: "Note" }).fill(note);
        await page.getByRole("button", { name: "Save note" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${note}`);
        await expect(page.getByText("Activations: 1", { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      }
      const saved = await readNote();
      expect(saved).toMatchObject({ note: "Offline note at 390×844", activations: 1, pid: expect.any(Number) });
      return saved;
    });
    await test.step("[WEB-018] [WEB-076] [WEB-078] Apply, save and restore settings within one generation", async () => {
      const api = instance.origin + "/api/web";
      const current = async () => (await (await page.request.get(api + "/generations/current")).json()).generation;
      const original = await current();
      await page.goto(instance.origin + "/settings");
      const panel = page.getByRole("region", { name: "System generations" });
      await expect(panel.getByText("Current · " + original.generationId.slice(0, 12))).toBeVisible();
      await panel.getByRole("button", { name: "Publication history" }).click();
      await panel.getByRole("button", { name: "Compare" }).first().click();
      const target = original.history.find((row: { generationId: string }) => row.generationId !== original.generationId);
      await expect(panel.getByText("chrona rollback " + target.generationId, { exact: true })).toBeVisible();
      await expect(panel.getByRole("button", { name: "Switch generation" })).toHaveCount(0);
      const history = async () => {
        const response = await page.request.get(api + "/config/history");
        expect(response.ok(), await response.text()).toBe(true);
        return (await response.json()).config;
      };
      const before = await history();
      const config = page.getByRole("region", { name: "Current configuration" });
      await expect(config.getByText(join(instance.root, "config"))).toBeVisible();
      const timeout = page.getByLabel("Task timeout (minutes)");
      await timeout.fill("17");
      await page.getByRole("button", { name: "Save task timeout" }).click();
      await config.getByRole("button", { name: "Changes since last save" }).click();
      await expect(config.getByRole("row", { name: /runTimeoutMinutes/ })).toContainText("17");
      await expect(config.getByText("Applied", { exact: true })).toBeVisible();
      expect((await current()).generationId).toBe(original.generationId);
      expect((await history()).entries).toEqual(before.entries);
      expect((await page.request.post(api + "/settings", { data: { baseline: original.baseline, revision: original.last.revision,
        settings: { runTimeoutMinutes: 19 } } })).ok()).toBe(false);
      await config.getByLabel("Version note (optional)").fill("Save timeout");
      await config.getByRole("button", { name: "Save version", exact: true }).click();
      await expect(config.getByText(/Version saved ·/)).toBeVisible();
      await page.reload();
      await expect(timeout).toHaveValue("17");
      await config.getByRole("button", { name: "Configuration history" }).click();
      await expect(config.getByText("Save timeout", { exact: true })).toBeVisible();
      const previous = config.getByRole("listitem").filter({ hasText: before.entries[0].commit.slice(0, 12) });
      await previous.getByRole("button", { name: "Compare" }).click();
      const review = page.getByRole("dialog");
      await expect(review.getByRole("row", { name: /runTimeoutMinutes/ })).toContainText("17");
      await review.getByRole("tab", { name: "Source diff" }).click();
      await expect(review.getByText(/runTimeoutMinutes/).first()).toBeVisible();
      const choose = review.getByRole("button", { name: "Restore configuration" });
      await choose.click();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      expect((await history()).effective.kernel.runTimeoutMinutes).toBe(17);
      await choose.click();
      await page.getByRole("button", { name: "Confirm restore" }).click();
      await expect(config.getByText(/Configuration restored ·/)).toBeVisible();
      await expect(timeout).toHaveValue("");
      expect((await history()).entries[0].message).toBe("restore: " + before.entries[0].commit);
      expect((await current()).generationId).toBe(original.generationId);
      expect(await readNote()).toEqual(saved);
      for (const language of ["zh-CN", "en"]) for (const theme of ["dark", "light"]) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem("chrona.web.language", language); localStorage.setItem("chrona.theme", theme);
        }, { language, theme });
        await page.reload();
        const section = page.getByRole("region", { name: language === "en" ? "System generations" : "系统代际" });
        await section.getByRole("button", { name: language === "en" ? "Publication history" : "发布历史" }).click();
        await section.getByRole("button", { name: language === "en" ? "Apps and verification" : "应用与验证状态" }).click();
        await section.getByRole("button", { name: language === "en" ? "Compare" : "比较差异" }).last().click();
        await expect(section.getByText(/chrona rollback [a-f0-9]{64}/)).toBeVisible();
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          await expect(section.getByText(/example-notes · [a-f0-9]{12}/)).toBeVisible();
          if (language === "en" && theme === "light" && viewport.width === 390) {
            const command = section.getByText(/chrona rollback/);
            await command.evaluate(element => element.scrollIntoView({ block: "center" }));
            await expect(command).toBeInViewport({ ratio: 1 });
            await page.screenshot({ path: info.outputPath("rollback.png") });
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
        }
      }
      await setViewport(viewports[2]);
    });
    await test.step("[WEB-021] Edit static settings without a settings handler and retain maintenance fields", async () => {
      const url = instance.origin + "/modules/" + example.moduleId + "?tab=settings";
      await page.goto(url);
      const title = page.getByLabel("Note title");
      await expect(title).toHaveValue("Untitled");
      await expect(page.getByRole("checkbox", { name: "Archive" })).toBeDisabled();
      await expect(page.getByText(/Edit the configuration source/)).toBeVisible();
      await title.fill("Team notes");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
      await page.reload();
      await expect(title).toHaveValue("Team notes");
      expect(await readNote()).toEqual(saved);
    });
    const generationId = await test.step("[WEB-017] Deny data deletion, then uninstall while keeping the note", async () => {
      const api = instance.origin + "/api/web";
      const before = (await (await page.request.get(api + "/generations/current")).json()).generation;
      await page.goto(instance.origin + "/modules/" + example.moduleId);
      for (const language of ["zh-CN", "en"]) for (const theme of ["dark", "light"]) {
        await page.evaluate(({ language, theme }) => {
          localStorage.setItem("chrona.web.language", language);
          localStorage.setItem("chrona.theme", theme);
        }, { language, theme });
        await page.reload();
        await expect(page.getByRole("button", { name: language === "en" ? "Uninstall and keep data" : "卸载并保留数据" })).toBeVisible();
        await expect(page.getByRole("button", { name: language === "en" ? "Delete app and data" : "删除应用及数据" })).toBeVisible();
        for (const viewport of viewports) {
          await page.setViewportSize(viewport);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
          if (language === "en" && theme === "light" && viewport.width === 390) await page.screenshot({ path: info.outputPath("uninstall.png") });
        }
      }
      await page.getByRole("button", { name: "Delete app and data" }).click();
      await expect(page.getByRole("button", { name: "Confirm deletion" })).toBeVisible();
      expect(await readNote()).toEqual(saved);
      await page.getByRole("button", { name: "Deny" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Denied" })).toBeVisible();
      await page.getByRole("button", { name: "Uninstall and keep data" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText("App data and files will be kept");
      expect(await readNote()).toEqual(saved);
      const result = page.waitForResponse(response => response.url() === `${api}/modules/${example.moduleId}/remove`);
      await dialog.getByRole("button", { name: "Confirm" }).click();
      const response = await result;
      expect(response.request().postDataJSON()).toEqual({ deleteData: false });
      expect(await response.json()).toMatchObject({ status: "done" });
      return before.generationId;
    });
    await stop(running);
    expect(() => process.kill(saved.pid, 0)).toThrow();

    await test.step("Recover the unavailable Web entry through local CLI commands", async () => {
      const selected = { id: web.moduleId, activeHash: web.hash };
      const webState = async () => (await instance.admin<Module[]>("modules")).find(module => module.id === web.moduleId);
      const [current] = JSON.parse((await instance.cli("generation", "list")).stdout);
      expect(current.generationId).not.toBe(generationId);
      await instance.admin("disable", web.moduleId!);
      expect(await webState()).toMatchObject({ ...selected, status: "paused" });
      const unavailable = await start();
      expect((await instance.get("/")).status).toBe(503);
      expect((await authStatus()).status).toBe(503);
      const doctor = await instance.cli("doctor");
      expect(doctor.code, doctor.stderr).toBe(0);
      expect(doctor.stdout).toContain("[ok] databaseIntegrity: SQLite integrity check passed");
      expect(doctor.stdout).toContain(`[warning] runtimeLock: Database lock is held by PID ${unavailable.pid}`);
      const locked = await instance.cli("generation", "activate", generationId);
      expect(locked.code).toBe(1);
      expect(locked.stderr).toContain("database is already in use by another running process");
      expect(await webState()).toMatchObject({ ...selected, status: "paused" });
      await stop(unavailable);

      const path = sqliteRuntimeLockPath(`file:${join(instance.dataDir, "chrona.db")}`);
      const malformed = "invalid lock fixture";
      await writeFile(path, malformed, { mode: 0o600 });
      const broken = await instance.cli("doctor");
      expect(broken.code).toBe(1);
      expect(broken.stdout).toContain("[error] runtimeLock: Malformed database lock");
      expect(await Bun.file(path).text()).toBe(malformed);
      await Bun.file(path).delete();

      const absentHash = "f".repeat(64);
      const absent = await instance.cli("generation", "activate", absentHash);
      expect(absent.code).toBe(1);
      expect(absent.stderr).toContain("No record was found");
      expect(await webState()).toMatchObject({ ...selected, status: "paused" });
      const restored = await instance.cli("generation", "activate", generationId);
      expect(restored.code, restored.stderr).toBe(0);
      expect(await webState()).toMatchObject({ ...selected, status: "active" });
    });

    const restarted = await start();
    await test.step("Reopen the registered page after an independent restart", async () => {
      expect(restarted.pid).not.toBe(running.pid);
      await expect.poll(async () => (await authStatus()).status, { timeout: 10_000 }).toBe(200);
      await setViewport(viewports[2]);
      await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${saved.note}`);
      await expect(page.getByText("Activations: 1", { exact: true })).toBeVisible();
      const restored = await readNote();
      expect(restored).toEqual({ ...saved, pid: expect.any(Number) });
      expect(restored.pid).not.toBe(saved.pid);
      const modules = await instance.admin<Module[]>("modules");
      expect(modules).toHaveLength(2);
      for (const application of [web, example]) {
        expect(modules).toContainEqual(expect.objectContaining({ name: application.package, id: application.moduleId, activeHash: application.hash, status: "active" }));
      }
      await context.clearCookies();
      await setViewport(viewports[2]);
      await expect(page.getByRole("heading", { name: "Sign in to Chrona" })).toBeVisible();
      await page.getByLabel("Sign-in password").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Saved note:" })).toHaveText(`Saved note: ${saved.note}`);
      await stop(restarted);
      expect(() => process.kill(restored.pid, 0)).toThrow();
      expect(await install(example.package, example.requestKey)).toEqual(example);
    });
  } finally {
    await instance.dispose();
    expect(existsSync(instance.root)).toBe(false);
  }
});
