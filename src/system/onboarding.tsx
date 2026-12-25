import { useEffect, useRef, useState } from "react";
import type { OnboardingProgress } from "../../onboarding";
import { useLocale, useTranslation } from "../locale";
import { navigate } from "../router";
import { Button, CheckControl, PageHeader, PageShell, SectionPanel, StatusBanner } from "../ui";
import { Alert, Badge, ItemRow } from "../steward-ui";
import { useAction } from "./action";
import { Approval } from "./components";
import { ProviderSettings } from "./provider-settings";
import { QueryStatus, useQuery } from "./query";
import type { Approval as ApprovalData } from "./types";

type Offer = {
  name: string; title: string; titleZh: string; category: string; commit: string; status: string;
  description?: string; descriptionEn?: string; requirements?: string; requirementsEn?: string; unavailable?: string; unavailableEn?: string;
  scenes?: string[]; notice?: string; noticeEn?: string; missing?: string[]; queue?: string;
  approvalId?: string; submission?: { error?: string };
};

export function Onboarding() {
  const t = useTranslation(), query = useQuery<OnboardingProgress>("onboarding");
  return query.data ? <Wizard initial={query.data} /> : <PageShell><PageHeader title={t("设置 Chrona")} /><QueryStatus query={query} /></PageShell>;
}

function Wizard({ initial }: { initial: OnboardingProgress }) {
  const t = useTranslation(), zh = useLocale() === "zh-CN", action = useAction();
  const [draft, setProgress] = useState<OnboardingProgress>();
  const saved = draft ?? initial;
  const heading = useRef<HTMLHeadingElement>(null);
  const catalog = useQuery<{ items: Offer[] }>("onboarding-catalog", {}, "fresh", saved.status === "incomplete" && saved.step !== "configure");
  const offers = catalog.data?.items ?? [];
  const firstVisit = !draft && saved.status === "incomplete" && saved.step === "select" && !saved.selected.length;
  const base = ["chat", "direct"].map(name => offers.find(item => item.name === name));
  const preinstalled = firstVisit && !catalog.error && base.every(item => item?.status === "installed");
  const progress: OnboardingProgress = preinstalled
    ? { ...saved, step: base.some(item => item?.approvalId) ? "review" : "configure", selected: ["direct"], preferred: "direct" }
    : saved;
  const { status, selected, preferred, step } = progress;
  const approvals = useQuery<ApprovalData[]>("approvals", {}, "fresh", status === "incomplete" && step === "review");
  const providers = offers.filter(item => item.category === "Providers").sort((a, b) => Number(b.name === "direct") - Number(a.name === "direct"));
  const [choices, choose] = useState<string[]>([]);
  const requested = ["chat", ...selected].map(name => offers.find(item => item.name === name));
  const ready = requested.every(item => item?.status === "installed" && !item.approvalId);
  const title = (item: Offer) => zh ? item.titleZh : item.title;
  const refresh = () => { catalog.retry(); approvals.retry(); };
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => {
    if (step !== "review" || status !== "incomplete") return;
    const timer = setInterval(() => { catalog.retry(); approvals.retry(); }, 3000);
    return () => clearInterval(timer);
  }, [step, status, catalog.retry, approvals.retry]);

  async function save(next: OnboardingProgress) {
    const saved = await action.call("onboarding-save", next) as OnboardingProgress;
    setProgress(saved);
    action.refresh();
  }
  function install() {
    void action.act(async () => {
      if (ready) return save({ ...progress, step: "configure" });
      await save({ ...progress, step: "review" });
      const results = await Promise.allSettled(requested.filter((item): item is Offer => item?.status === "available")
        .map(item => action.call("onboarding-install", { name: item.name, commit: item.commit })));
      refresh();
      const failures = results.flatMap(result => result.status === "rejected" ? [String(result.reason)] : []);
      if (failures.length) throw new Error(failures.join("\n"));
    });
  }
  async function skip() {
    await save({ ...progress, status: "skipped" });
    navigate("/apps");
  }
  if (status !== "incomplete") return <PageShell width="standard">
    <PageHeader level={1} title={t("设置 Chrona")} />
    <StatusBanner title={t(status === "complete" ? "已完成设置" : "已跳过设置")} action={<Button onClick={() => void action.act(async () => {
      await save({ ...progress, status: "incomplete", step: "select" });
    })}>{t("重新打开向导")}</Button>} />
    {action.error && <Alert>{action.error}</Alert>}
  </PageShell>;
  if (firstVisit && !catalog.data) return <PageShell width="narrow">
    <PageHeader level={1} title={t("设置 Chrona")} actions={<Button disabled={action.pending} onClick={() => void action.act(skip)}>{t("稍后设置")}</Button>} />
    <QueryStatus query={catalog} />
    {action.error && <Alert>{action.error}</Alert>}
  </PageShell>;
  if (step === "configure") return <ProviderSettings onboarding preinstalled={preinstalled} selected={preferred} selectedModules={selected}
    onBack={() => save({ ...progress, step: preinstalled ? "select" : "review" })} onSkip={skip}
    onComplete={() => save({ ...progress, step: "recommend" })} />;

  if (step === "recommend") {
    const available = offers.filter(item => item.scenes?.length && item.status === "available" && !item.queue && !item.unavailable);
    const names = new Set(choices);
    const required = new Set<string>();
    let blocked = false;
    for (const name of names) {
      const item = available.find(entry => entry.name === name);
      if (!item) { blocked = true; continue; }
      for (const dep of item.missing ?? []) { required.add(dep); names.add(dep); }
    }
    const final = available.filter(item => names.has(item.name));
    const finish = (submit: boolean) => void action.act(async () => {
      if (submit) await action.call("onboarding-selected", { items: final.map(({ name, commit }) => ({ name, commit })) });
      await save({ ...progress, status: "complete" });
      navigate("/chat");
    });
    return <PageShell width="narrow">
      <PageHeader level={1} title={t("选择可选应用")} actions={<Button disabled={action.pending} onClick={() => finish(false)}>{t("跳过并进入 Chat")}</Button>} />
      <QueryStatus query={catalog} />
      {action.error && <Alert>{action.error}</Alert>}
      <SectionPanel title={t("自定义选择")} headingRef={heading} subtitle={t("按场景选择后仍可修改。安装在后台继续，进度和审批可在商店查看。") }>
        <div className="ui-actions">{Object.entries({ daily: "日常助理", study: "工作与学习", development: "编程与开发", custom: "自定义选择" }).map(([scene, label]) =>
          <Button key={scene} disabled={action.pending || !catalog.data || !!catalog.error} onClick={() => choose(available.filter(item => item.scenes?.includes(scene)).map(item => item.name))}>{t(label)}</Button>)}</div>
        {available.map(item => <ItemRow key={item.name} title={<label htmlFor={item.name}>{title(item)}</label>}
          subtitle={[zh ? item.description : item.descriptionEn, zh ? item.notice : item.noticeEn, required.has(item.name) && t("需一并安装")].filter(Boolean).join(" · ")}
          primaryAction={<CheckControl id={item.name} checked={names.has(item.name)} disabled={action.pending || required.has(item.name)}
            onCheckedChange={() => choose(names.has(item.name) ? choices.filter(name => name !== item.name) : [...choices, item.name])} aria-label={title(item)} />} />)}
        {blocked && <Alert>{t("所选应用需要暂不可用的依赖。请调整选择。")}</Alert>}
        {final.length > 0 && <StatusBanner title={t("确认安装清单")}>
          {final.map(title).join(zh ? "、" : ", ")} · {t("推荐应用不额外调用模型。使用外部服务可能产生费用。")}
        </StatusBanner>}
        <Button variant="primary" disabled={action.pending || !!catalog.error || blocked || !final.length} onClick={() => finish(true)}>{t("确认安装并进入 Chat")}</Button>
      </SectionPanel>
    </PageShell>;
  }

  const selecting = step === "select";
  const activated = requested.filter(item => item?.status === "installed").length;
  const back = () => void action.act(() => save({ ...progress, step: "select" }));
  return <PageShell width="narrow">
    <PageHeader level={1} title={t("开始使用 Chat")} badge={<Badge>{selecting ? 1 : 2} / 3</Badge>}
      actions={<Button type="button" disabled={action.pending} onClick={() => void action.act(skip)}>{t("稍后设置")}</Button>} />
    {action.error && <Alert>{action.error}</Alert>}
    <QueryStatus query={catalog} />
    {selecting ? <><SectionPanel flush title={t("1. 选择如何连接模型")} headingRef={heading}
      subtitle={t("选一个你已经能用的模型服务，也可以多选。Chat 将和所选应用一起安装。")}>
      {providers.map(item => {
        const checked = selected.includes(item.name);
        const available = ["installed", "available", "pending_approval", "checking"].includes(item.status);
        const id = `onboarding-choice-${item.name}`;
        return <ItemRow key={item.name} title={<label htmlFor={id}>{title(item)}</label>}
          subtitle={<><span>{t(item.name === "direct" ? "使用 API Key 直连" : item.name === "remote" ? "远端节点连接" : "本机已登录的 AI 工具")} · {zh ? item.description : item.descriptionEn}</span><br />
            <span id={`${id}-requirements`}>{[zh ? item.requirements : item.requirementsEn, zh ? item.unavailable : item.unavailableEn].filter(Boolean).join(" · ")}</span></>}
          primaryAction={<CheckControl id={id} name={item.name} checked={checked} aria-describedby={`${id}-requirements`} aria-label={title(item)}
            disabled={action.pending || !available && !checked} onCheckedChange={() => setProgress({ ...progress,
              selected: checked ? selected.filter(name => name !== item.name) : [...selected, item.name],
              preferred: checked && preferred === item.name ? null : preferred,
            })} />} />;
      })}
    </SectionPanel>
      <Button variant="primary" type="button" disabled={action.pending || !catalog.data || !selected.length}
        onClick={install}>{t(ready && selected.length ? "继续使用已安装的应用" : "安装 Chat 和所选应用")}</Button>
    </> : <SectionPanel title={t("2. 安装并启用应用")} headingRef={heading}
      subtitle={t("已启用 {{value1}} / {{value2}} 个应用。检查下方权限并批准，各应用才会启用。", { value1: String(activated), value2: String(requested.length) })}
      action={<Button type="button" disabled={action.pending} onClick={back}>{t("返回选择")}</Button>}>
      {(catalog.data || approvals.error) && <QueryStatus query={approvals} />}
      {catalog.data && (approvals.data || approvals.error) && requested.map((item, index) => {
        if (!item) return <StatusBanner key={index} title={t("商店中缺少该应用")} tone="warning" />;
        const approval = approvals.data?.find(row => row.id === item.approvalId && row.action === "activate_module");
        return approval ? <Approval key={approval.id} props={{ approval, summarize: true }} />
          : <StatusBanner key={item.name} tone={item.status === "installed" ? "success" : item.status === "rejected" ? "warning" : "neutral"}
            title={`${title(item)} · ${t(states[item.status] ?? "暂不可用")}`}>
            {item.submission?.error ?? (zh ? item.unavailable : item.unavailableEn)}
          </StatusBanner>;
      })}
      {ready && <Button type="button" variant="primary" disabled={action.pending}
        onClick={() => void action.act(() => save({ ...progress, step: "configure" }))}>{t("继续配置模型")}</Button>}
      {requested.some(item => item?.status === "available") &&
        <Button type="button" disabled={action.pending} onClick={install}>{t("重试未启用的应用")}</Button>}
    </SectionPanel>}
  </PageShell>;
}

const states: Record<string, string> = {
  available: "等待下载", installed: "已启用", checking: "正在安装和检查", pending_approval: "等待审批", rejected: "安装或审批未通过", unconfirmed: "等待确认结果", inactive: "已停用", unavailable: "暂不可用",
};
