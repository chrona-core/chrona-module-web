import { translate as t } from "../locale";
type Args = Record<string, unknown>;
export type SystemHost = {
  web: (path: string, options?: { method?: string; body?: unknown; raw?: boolean }) => Promise<unknown>;
  tool: (target: string, args: Args) => Promise<unknown>;
  /** Paths are relative to /api/web/auth; credentials must never enter the Web module proxy. */
  auth?: (path: string, options?: { method?: string; body?: unknown; accessKey?: string }) => Promise<unknown>;
  login?: (password: string) => Promise<void>;
};

/** Used by the system view; registered pages receive their original module-scoped deps. */
export function systemCall(host: SystemHost) {
  const post = (path: string, body: unknown) => host.web(path, { method: "POST", body });
  const id = (args: Args) => encodeURIComponent(String(args.id ?? ""));
  const auth = (path: string, options?: Parameters<NonNullable<SystemHost["auth"]>>[1]) => {
    if (!host.auth) throw new Error(t("当前页面无法访问登录服务，请刷新页面。"));
    return host.auth(path, options);
  };
  const actions: Record<string, (args: Args) => Promise<unknown>> = {
    overview: args => host.web(`/modules/${id(args)}/summary`).catch((error: Error) => { if (/not found/i.test(error.message)) return { app: null }; throw error; }),
    tools: args => host.web(`/tools?query=${encodeURIComponent(String(args.query ?? ""))}${args.audience === "user" ? "&audience=user" : ""}`),
    pages: () => host.web("/pages"),
    credentials: () => host.web("/credentials"),
    "detail-activity": args => host.web(`/activity?module=${encodeURIComponent(String(args.module))}`).then(result => (result as { items: unknown[] }).items),
    diagnostics: args => host.web(`/modules/${id(args)}/diagnostics`).then(result => { const view = (result as unknown[])[0]; if (!view) throw new Error(t("没有诊断记录")); return { view }; }).catch((error: Error) => ({ failure: error.message })),
    "module-disable": args => post(`/modules/${id(args)}/disable`, {}),
    "module-register": args => post(`/modules/${id(args)}/register`, { hash: args.hash }),
    "module-enable": args => post(`/modules/${id(args)}/enable`, {}),
    "module-remove": args => post(`/modules/${id(args)}/remove`, args.deleteData === true ? { deleteData: true } : {}),
    settings: () => host.web("/settings"),
    "kernel-update": () => host.web("/kernel-update"),
    "update-source": args => post("/kernel-update", args),
    "module-settings": args => host.web(`/modules/${id(args)}/settings`),
    "module-settings-write": args => post(`/modules/${id(args)}/settings`, args.input),
    providers: () => host.web("/providers"),
    "provider-models": args => host.web(`/provider-models?id=${encodeURIComponent(String(args.id))}&hash=${encodeURIComponent(String(args.hash))}`),
    "settings-update": args => post("/settings", args),
    "config-history": args => host.web("/config/history" + (args.commit ? `?commit=${encodeURIComponent(String(args.commit))}` : ""))
      .then(result => (result as { config: unknown }).config),
    "config-commit": args => post("/config/commit", args),
    "config-restore": args => post("/config/restore", args),
    generations: () => host.web("/generations/current").then(result => (result as { generation: unknown }).generation),
    "generation-preview": args => post("/generations/preview", args),
    "generation-switch": args => post("/generations/switch", args),
    "secret-save": args => post(`/secrets/${id(args)}`, { value: args.value }),
    "secret-remove": args => post(`/secrets/${id(args)}/remove`, args.field ? { field: args.field } : {}),
    authorize: args => post(`/secrets/${id(args)}/authorize`, args.value),
    call: args => post("/call", { target: args.target, args: args.args }),
    "recent-chat": () => host.web("/recent-chat"),
    onboarding: () => host.web("/onboarding"),
    "onboarding-save": args => post("/onboarding", args),
    "onboarding-selected": args => post("/onboarding/selected", args),
    "onboarding-catalog": () => host.web("/onboarding/catalog"),
    "onboarding-install": args => post("/onboarding/install", args),
    approvals: () => host.web("/approvals"),
    today: () => host.web("/today-content"),
    runtime: () => host.web("/runtime"),
    runs: () => host.web("/runs"),
    modules: () => host.web("/modules"),
    "system-apps": () => host.web("/system-apps"),
    activity: args => host.web(`/activity?${new URLSearchParams(Object.entries({ module: args.module, before: args.before }).filter(([, value]) => value).map(([key, value]) => [key, String(value)]))}`),
    resolve: args => post(`/approvals/${id(args)}/resolve`, { decision: args.decision }),
    feedback: args => host.tool("notify.feedback", { id: args.id, feedback: args.feedback }),
    "auth-status": args => auth("/status", typeof args.accessKey === "string" ? { accessKey: args.accessKey } : undefined),
    "auth-setup": args => auth("/setup", { method: "POST", body: { password: args.password } }),
    "auth-password": args => auth("/password", { method: "POST", body: { currentPassword: args.currentPassword, password: args.password } }),
    login: args => host.auth ? auth("/login", { method: "POST", body: { password: args.password } }) : host.login ? host.login(String(args.password ?? "")) : Promise.reject(new Error(t("当前页面无法访问登录服务，请刷新页面。"))),
  };
  return async (target: string, args: Args): Promise<unknown> => {
    const name = target.slice(5), action = target.startsWith("$web.") && Object.hasOwn(actions, name) ? actions[name] : undefined;
    if (!action) throw new Error(t("未知系统操作：{{value1}}", { value1: target }));
    return action(args);
  };
}
