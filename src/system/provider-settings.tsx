import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Laptop, Plus, Server } from "lucide-react";
import type { ProviderDashboardView, ProviderDriverCard, ProviderHostGroup } from "../../provider-dashboard-types";
import { useTranslation } from "../locale";
import { Sheet } from "../overlays";
import { confirmDiscard } from "../router";
import { Badge, ItemRow } from "../steward-ui";
import { Disclosure, Button, PageHeader, PageShell, SectionPanel, Select, StatusBanner } from "../ui";
import { Alert } from "../steward-ui";
import { useAction } from "./action";
import { ModuleSettingsPanel } from "./declarative-settings";
import { QueryStatus, useQuery } from "./query";
import type { RegisteredPage } from "./registered-pages";

type Drawer = { id: string; name: string; title: string };
const status = {
  online: { label: "在线", tone: "success" }, offline: { label: "离线", tone: "warning" },
  missing_credentials: { label: "缺少凭据", tone: "warning" }, disabled: { label: "已停用", tone: "neutral" },
} as const;
const moduleTitles: Record<string, string> = { pi: "Pi", codex: "Codex", direct: "Direct", antigravity: "Antigravity", remote: "Remote" };
const capabilityLabels = { conversation: "对话", completion: "补全", images: "图片", resume: "会话续接" } as const;

function DriverCard({ driver: initial, hash, preferred, selected, pending, configure, setDefault }: {
  hash?: string;
  driver: ProviderDriverCard; preferred: boolean; selected: boolean; pending: boolean; configure: () => void; setDefault?: () => void;
}) {
  const catalog = useQuery<Pick<ProviderDriverCard, "models" | "defaultModel" | "modelsError" | "modelsTruncated">>(
    "provider-models", { id: initial.id, hash }, 0, !!initial.modelsPending && !!hash);
  const driver = { ...initial, ...catalog.data };
  const t = useTranslation(), { label, tone } = status[driver.statusState];
  return <li className="provider-driver" data-provider={driver.id} data-selected={selected || undefined}>
    <div className="provider-driver-header">
      <div className="provider-driver-info">
        <div className="provider-badges"><strong>{driver.name}</strong><Badge variant={tone}>{t(label)}</Badge>{preferred && <Badge variant="info">{t("新对话默认")}</Badge>}</div>
        <div className="provider-badges">{Object.entries(capabilityLabels).map(([key, title]) => driver.capabilities[key as keyof typeof capabilityLabels] && <Badge key={key}>{t(title)}</Badge>)}</div>
        {initial.modelsPending && !catalog.data && <QueryStatus query={catalog} />}
        {driver.available && (!initial.modelsPending || catalog.data) && !driver.modelsError && <p className="muted">{t("默认模型：{{value1}} · 共 {{value2}} 个可用模型", { value1: driver.defaultModel ?? t("未指定"), value2: `${driver.models.length}${driver.modelsTruncated ? "+" : ""}` })}</p>}
        {driver.statusReason && <p className="muted">{t(driver.statusReason)}</p>}
        {driver.modelsError && <p className="muted">{t("模型读取失败：{{value1}}", { value1: t(driver.modelsError) })} {initial.modelsPending && <Button size="sm" onClick={catalog.retry}>{t("重试")}</Button>}</p>}
      </div>
      <div className="provider-badges">
        {setDefault && <Button size="sm" disabled={pending} onClick={setDefault}>{t(preferred ? "恢复自动选择" : "设为默认")}</Button>}
        <Button size="sm" onClick={configure}>{t("配置")}</Button>
      </div>
    </div>
    {driver.models.length > 0 && <Disclosure className="provider-models-disclosure" title={t("查看可用模型（{{value1}}）", { value1: String(driver.models.length) })}>
      <ul>{driver.models.map(model => <li key={model.id}>
        <div className="provider-badges"><strong>{model.label}</strong>{model.label !== model.id && <code>{model.id}</code>}{model.id === driver.defaultModel && <Badge variant="info">{t("默认模型")}</Badge>}</div>
        {model.effort && <div className="provider-badges"><span className="muted">{t("思考强度")}</span>{model.effort.options.map(option => <Badge key={option} variant={option === model.effort?.default ? "info" : "neutral"}>{option}{option === model.effort?.default && ` · ${t("默认")}`}</Badge>)}</div>}
      </li>)}</ul>
    </Disclosure>}
  </li>;
}

function HostSubtitle({ host }: { host: ProviderHostGroup }) {
  const t = useTranslation(), Icon = host.locality === "local" ? Laptop : Server;
  const policy = host.directoryPolicy;
  const subtitle = host.locality === "local" ? [host.hostname, host.platform] : [host.endpoint, host.hostId];
  return <span className="provider-badges"><Icon size={16} aria-hidden="true" />{subtitle.filter(Boolean).join(" · ")}
    {policy && <span title={policy.allowedRoots.join("\n")}><Badge>{policy.mode === "unrestricted" ? t("全盘可访问") : t("目录受限（{{value1}} 个根目录）", { value1: String(policy.allowedRoots.length) })}</Badge></span>}
  </span>;
}

export function ProviderSettings({ selected, onboarding = false, preinstalled, selectedModules, onBack, onSkip, onComplete }: {
  selected: string | null; onboarding?: boolean; preinstalled?: boolean; selectedModules?: string[]; onBack?: () => Promise<void>; onSkip?: () => Promise<void>; onComplete?: () => Promise<void>;
}) {
  const t = useTranslation(), action = useAction();
  const client = useQueryClient();
  const dashboard = useQuery<ProviderDashboardView>("providers", {}, 0, true, onComplete ? 3000 : false);
  const providers = { ...dashboard, retry: () => {
    dashboard.retry();
    void client.invalidateQueries({ queryKey: ["system", "provider-models"] });
  } };
  const pages = useQuery<RegisteredPage[]>("pages", {}, 30, true, onComplete ? 3000 : false);
  const [drawer, setDrawer] = useState<Drawer>();
  const [tested, setTested] = useState<string>();
  const [defaultId, setDefaultId] = useState<string>();
  const [configureId, setConfigureId] = useState<string>();
  const testConnection = useAction();
  const wizardHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { wizardHeading.current?.focus(); }, [!!providers.data]);
  const data = providers.data, hosts = data?.hosts ?? [], drivers = hosts.flatMap(host => host.drivers);
  const remote = data?.remoteModule, chat = data?.chatModule;
  const online = hosts.filter(host => host.drivers.some(driver => driver.available)).length;
  const conversations = drivers.filter(driver => driver.available && driver.capabilities.conversation).length;
  const issues = drivers.some(driver => driver.statusState === "offline" || driver.statusState === "missing_credentials" || driver.modelsError);
  const preferred = data?.preferred && (drivers.find(driver => driver.id === data.preferred)?.name ?? data.preferred);
  const candidates = drivers.filter(driver => driver.registered && driver.capabilities.conversation &&
    (!selectedModules || selectedModules.includes(driver.moduleName)));
  const selectedDriver = candidates.find(driver => driver.id === selected || driver.moduleName === selected);
  const defaultProvider = defaultId ?? selectedDriver?.id ?? "";
  const defaultDriver = candidates.find(driver => driver.id === defaultProvider)
    ?? candidates.find(driver => driver.available) ?? candidates[0];
  const firstProvider = candidates.find(driver => driver.id === configureId) ?? defaultDriver;
  const chatReady = pages.data?.some(page => page.module === "chat" && page.id === "main");
  const remoteNeedsHost = remote && selectedModules?.includes(remote.name) && !candidates.some(driver => driver.moduleName === remote.name);
  const direct = firstProvider?.moduleName === "direct";
  const testPassed = Boolean(firstProvider && tested === firstProvider.id);
  const manage = (module: { id: string; name: string }, title: string) => setDrawer({ ...module, title });
  const setDefault = (value: string) => void action.act(async () => {
    if (!chat) return;
    await action.call("module-settings-write", { id: chat.id, input: { action: "write", base: chat.base, values: { defaultProvider: value } } });
    providers.retry();
  });
  if (onComplete) return <PageShell width="narrow">
    <PageHeader level={1} title={t("开始使用 Chat")} badge={!preinstalled && <Badge>3 / 3</Badge>} actions={<>
      {onBack && <Button disabled={action.pending} onClick={() => void action.act(onBack)}>{t(preinstalled ? "选择其他提供方" : "返回安装")}</Button>}
      {onSkip && <Button disabled={action.pending} onClick={() => void action.act(onSkip)}>{t("稍后设置")}</Button>}
    </>} />
    <QueryStatus query={providers} />
    {action.error && <Alert>{action.error}</Alert>}
    {data && <SectionPanel title={t(preinstalled ? "连接模型" : "3. 配置模型并开始对话")} headingRef={wizardHeading}>
      {candidates.length > 1 && <Select label={t("新对话默认")} value={defaultDriver?.id || ""}
        options={candidates.map(driver => ({ value: driver.id, label: driver.name }))}
        onChange={setDefaultId} />}
      {selectedModules && selectedModules.length > 1 && <div role="status" aria-atomic="false">
        {selectedModules.flatMap(name => {
          const matching = candidates.filter(driver => driver.moduleName === name);
          if (!matching.length) return [<ItemRow key={name} title={moduleTitles[name] ?? name}
            subtitle={t(name === remote?.name ? "请先添加远端节点。" : "等待提供方注册")} />];
          return matching.map(driver => <ItemRow key={driver.id} title={driver.name}
            subtitle={driver.statusReason ? t(driver.statusReason) : t(status[driver.statusState].label)}
            primaryAction={driver.id === firstProvider?.id ? <Badge variant="info">{t("正在配置")}</Badge>
              : <Button size="sm" onClick={() => void confirmDiscard().then(proceed => {
                if (proceed) { setConfigureId(driver.id); setTested(undefined); }
              })}>{t("配置 {{value1}}", { value1: driver.name })}</Button>} />);
        })}
      </div>}
      <StatusBanner tone={testPassed ? "success" : firstProvider?.available ? "neutral" : "warning"}
        title={t(testPassed ? "模型连接测试通过" : firstProvider?.available ? direct ? "已配置，尚未测试所选模型。" : "模型提供方已就绪。" : remoteNeedsHost && !firstProvider
          ? "请先添加远端节点。" : !firstProvider ? "正在等待模型提供方就绪…" : direct
          ? "请保存模型地址、模型 ID 和 API Key。" : "请按下方提示启用所选模型。")}
        action={direct && <Button disabled={!firstProvider?.available || testConnection.pending} onClick={() => void testConnection.act(async () => {
          if (!firstProvider) return;
          setTested(undefined);
          const result = await testConnection.call("module-settings-write", { id: firstProvider.moduleId, input: { action: "test-connection" } }) as { ok: boolean; message: string };
          if (!result.ok) throw new Error(result.message);
          setTested(firstProvider.id);
        })}>{t(testConnection.pending ? "正在测试连接…" : "测试连接")}</Button>}>
        {firstProvider?.statusReason && t(firstProvider.statusReason)}
      </StatusBanner>
      {testConnection.error && <Alert>{t(testConnection.error)}</Alert>}
      {firstProvider && <ModuleSettingsPanel key={firstProvider.id} id={firstProvider.moduleId} name={firstProvider.moduleName}
        onSave={() => { setTested(undefined); providers.retry(); }} />}
      {remoteNeedsHost && <ModuleSettingsPanel id={remote.id} name={remote.name} onSave={providers.retry} />}
      <Button variant="primary" disabled={action.pending || !chatReady || !chat || !defaultDriver?.available || (defaultDriver.moduleName === "direct" && tested !== defaultDriver.id)}
        onClick={() => void action.act(async () => {
          if (!chat || !defaultDriver) return;
          await action.call("module-settings-write", { id: chat.id, input: { action: "write", base: chat.base, values: { defaultProvider: defaultDriver.id } } });
          await onComplete();
        })}>{t("下一步，选择应用")}</Button>
    </SectionPanel>}
  </PageShell>;
  return <PageShell width="standard">
    <PageHeader level={1} title={t("模型提供方")} actions={<>
      <a className="ui-button" data-size="sm" href="/settings"><ArrowLeft size={15} aria-hidden="true" />{t("设置")}</a>
      <Button size="sm" onClick={providers.retry}>{t("刷新")}</Button>
      {remote && <Button size="sm" onClick={() => manage(remote, t("管理远端节点"))}><Plus size={15} aria-hidden="true" />{t("管理远端节点")}</Button>}
      {!onboarding && chatReady && <a className="ui-button" data-variant="primary" data-size="sm" href="/chat">{t("前往对话")}</a>}
    </>} />
    <QueryStatus query={providers} />
    {action.error && <Alert>{action.error}</Alert>}
    {onboarding && data && <SectionPanel title={t("完成最后一步即可开始对话")}>
      <StatusBanner tone={testPassed ? "success" : firstProvider?.available ? "neutral" : "warning"} title={t(testPassed ? "模型连接测试通过" : direct
        ? firstProvider.available ? "模型已配置，可测试连接。" : "请配置 API Key 和模型 ID。"
        : firstProvider?.available ? "模型提供方已就绪。" : firstProvider?.id === "pi" ? "请确认本机已安装 Pi 并完成模型认证。" : "请选择并配置模型提供方。")} />
      {testConnection.error && <Alert>{t(testConnection.error)}</Alert>}
      <div className="provider-badges">
        {firstProvider && <Button size="sm" onClick={() => {
          setTested(undefined);
          manage({ id: firstProvider.moduleId, name: firstProvider.moduleName }, t("{{value1}}的设置", { value1: firstProvider.name }));
        }}>{t("配置")}</Button>}
        {direct && <Button size="sm" disabled={!firstProvider.available || testConnection.pending} onClick={() => void testConnection.act(async () => {
          setTested(undefined);
          const result = await testConnection.call("module-settings-write", { id: firstProvider.moduleId, input: { action: "test-connection" } }) as { ok: boolean; message: string };
          if (!result.ok) throw new Error(result.message);
          setTested(firstProvider.id);
        })}>{t(testConnection.pending ? "正在测试连接…" : "测试连接")}</Button>}
        {chatReady && (testPassed || firstProvider?.available) &&
          <a className="ui-button" data-variant="primary" data-size="sm" href="/chat">{t("前往对话")}</a>}
      </div>
    </SectionPanel>}
    {data && <StatusBanner tone={issues ? "warning" : "neutral"}
      title={t("在线节点 {{value1}} / {{value2}} · 可用对话提供方 {{value3}} 个", { value1: String(online), value2: String(hosts.length), value3: String(conversations) })}
      action={chat && preferred && !drivers.some(driver => driver.id === data.preferred && driver.registered && driver.capabilities.conversation) ? <Button size="sm" disabled={action.pending} onClick={() => setDefault("")}>{t("恢复自动选择")}</Button> : undefined}>
      <span>{t("新对话默认")} · {preferred || t("自动选择")}</span>
    </StatusBanner>}
    {hosts.map(host => <SectionPanel flush key={host.key} title={t(host.hostName)} subtitle={<HostSubtitle host={host} />}
      action={host.manageModule && <Button size="sm" onClick={() => manage(host.manageModule!, t("管理远端节点"))}>{t("管理节点")}</Button>}>
      <ul className="provider-driver-list">{host.drivers.map(driver => <DriverCard key={driver.id} driver={driver} hash={data?.items.find(item => item.id === driver.id)?.hash} selected={driver.id === selected}
        preferred={driver.id === data?.preferred} pending={action.pending}
        configure={() => manage({ id: driver.moduleId, name: driver.moduleName }, t("{{value1}}的设置", { value1: driver.name }))}
        setDefault={chat && driver.registered && driver.capabilities.conversation ? () => setDefault(driver.id === data?.preferred ? "" : driver.id) : undefined} />)}</ul>
    </SectionPanel>)}
    {data && !hosts.length && <StatusBanner title={t("尚未安装模型提供方")} action={<a className="ui-button" data-variant="outline" data-size="sm" href="/onboarding">{t("打开设置向导")}</a>} />}
    {drawer && <Sheet open title={drawer.title} closeLabel={t("关闭")} className="app-settings-overlay" onClose={() => {
      void confirmDiscard().then(proceed => { if (proceed) { setDrawer(undefined); providers.retry(); } });
    }}><div className="app-settings-overlay-body"><ModuleSettingsPanel id={drawer.id} name={drawer.name} onSave={providers.retry} /></div></Sheet>}
  </PageShell>;
}
