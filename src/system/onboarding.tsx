import { useEffect, useRef, useState } from "react";
import type { OnboardingProgress } from "../../onboarding";
import { useLocale, useTranslation } from "../locale";
import { navigate } from "../router";
import { Button, Input, PageHeader, PageShell, SectionPanel, Select, StatusBanner } from "../ui";
import { Alert, ItemRow } from "../steward-ui";
import { useAction } from "./action";
import { Approval } from "./components";
import { ProviderSettings } from "./provider-settings";
import { QueryStatus, useQuery } from "./query";
import type { Approval as ApprovalData } from "./types";

type Offer = {
  name: string; title: string; titleZh: string; category: string; commit: string; status: string;
  requirements?: string; requirementsEn?: string; unavailable?: string; unavailableEn?: string;
  approvalId?: string; submission?: { error?: string };
};

export function Onboarding() {
  const t = useTranslation(), query = useQuery<OnboardingProgress>("onboarding");
  return query.data ? <Wizard initial={query.data} /> : <PageShell><PageHeader title={t("设置 Chrona")} /><QueryStatus query={query} /></PageShell>;
}

function Wizard({ initial }: { initial: OnboardingProgress }) {
  const t = useTranslation(), zh = useLocale() === "zh-CN", action = useAction();
  const [progress, setProgress] = useState(initial);
  const { status, selected, preferred, step } = progress;
  const heading = useRef<HTMLHeadingElement>(null);
  const catalog = useQuery<{ items: Offer[] }>("onboarding-catalog", {}, 0, status === "incomplete" && step !== "configure");
  const approvals = useQuery<ApprovalData[]>("approvals", {}, 0, status === "incomplete" && step === "review");
  const offers = catalog.data?.items ?? [];
  const providers = offers.filter(item => item.category === "Providers");
  const requested = ["chat", ...selected].map(name => offers.find(item => item.name === name));
  const ready = requested.every(item => item?.status === "installed");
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
      await save({ ...progress, step: "review" });
      const results = await Promise.allSettled(requested.filter((item): item is Offer => item?.status === "available")
        .map(item => action.call("onboarding-install", { name: item.name, commit: item.commit })));
      refresh();
      const failures = results.flatMap(result => result.status === "rejected" ? [String(result.reason)] : []);
      if (failures.length) throw new Error(failures.join("\n"));
    });
  }
  const skip = () => void action.act(async () => {
    await save({ ...progress, status: "skipped" });
    navigate("/apps");
  });
  if (status !== "incomplete") return <PageShell width="standard">
    <PageHeader level={1} title={t("设置 Chrona")} />
    <StatusBanner title={t(status === "complete" ? "已完成设置" : "已跳过设置")} action={<Button onClick={() => void action.act(async () => {
      await save({ ...progress, status: "incomplete", step: "select" });
    })}>{t("重新打开向导")}</Button>} />
    {action.error && <Alert>{action.error}</Alert>}
  </PageShell>;
  if (step === "configure") return <ProviderSettings onboarding selected={preferred} selectedModules={selected}
    onBack={() => save({ ...progress, step: "review" })}
    onComplete={async () => { await save({ ...progress, status: "complete" }); navigate("/chat"); }} />;

  const phase = step === "select" ? t("选择提供方") : t("检查并启用应用");
  return <PageShell width="standard">
    <PageHeader level={1} title={phase} badge={<span aria-current="step">{t("第 {{value1}} 步，共 4 步", { value1: step === "select" ? "2" : "3" })}</span>} />
    {action.error && <Alert>{action.error}</Alert>}
    <QueryStatus query={catalog} />
    {step === "select" ? <SectionPanel flush title={t("模型提供方")} headingRef={heading}
      subtitle={t("选择要与 Chat 一起安装的提供方。可选择多个，也可以稍后设置。")}
      action={<Button type="button" disabled={action.pending} onClick={skip}>{t("跳过设置")}</Button>}>
      {providers.map(item => {
        const checked = selected.includes(item.name);
        const available = ["installed", "available", "pending_approval", "checking"].includes(item.status);
        return <ItemRow key={item.name} title={title(item)}
          subtitle={[zh ? item.requirements : item.requirementsEn, zh ? item.unavailable : item.unavailableEn].filter(Boolean).join(" · ")}
          primaryAction={<Input type="checkbox" checked={checked} aria-label={t("选择 {{value1}}", { value1: title(item) })}
            disabled={action.pending || !available && !checked} onChange={() => setProgress({ ...progress,
              selected: checked ? selected.filter(name => name !== item.name) : [...selected, item.name],
              preferred: checked && preferred === item.name ? null : preferred,
            })} />} />;
      })}
      {selected.length > 0 && <ItemRow title={t("新对话默认")}
        primaryAction={<Select label={t("新对话默认")} hideLabel value={preferred ?? ""}
          options={[{ value: "", label: t("自动选择") }, ...providers.filter(item => selected.includes(item.name)).map(item => ({ value: item.name, label: title(item) }))]}
          onChange={value => setProgress({ ...progress, preferred: value || null })} />} />}
      {catalog.data && <ItemRow title="Chat" subtitle={t("安装 Chat 后即可配置模型并开始对话。")}
        primaryAction={<Button variant="primary" type="button" disabled={action.pending || selected.length === 0} onClick={install}>{t("提交安装")}</Button>} />}
    </SectionPanel> : <SectionPanel title={t("待处理的应用")} headingRef={heading}
      subtitle={t("查看权限详情，逐项批准要启用的应用。")}
      action={<Button type="button" disabled={action.pending} onClick={refresh}>{t("刷新")}</Button>}>
      <QueryStatus query={approvals} />
      <Button type="button" disabled={action.pending} onClick={skip}>{t("跳过设置")}</Button>
      {catalog.data && requested.map((item, index) => {
        if (!item) return <StatusBanner key={index} title={t("商店中缺少该应用")} tone="warning" />;
        const approval = approvals.data?.find(row => row.id === item.approvalId && row.action === "activate_module");
        return approval ? <Approval key={approval.id} props={{ approval, summarize: true }} />
          : <StatusBanner key={item.name} tone={item.status === "installed" ? "success" : "neutral"} title={`${title(item)} · ${t(states[item.status] ?? "暂不可用")}`}>
            {item.submission?.error ?? (zh ? item.unavailable : item.unavailableEn)}
          </StatusBanner>;
      })}
      <ItemRow title={t("下一步")}
        primaryAction={<>
          <Button type="button" disabled={action.pending} onClick={() => void action.act(() => save({ ...progress, step: "select" }))}>{t("返回选择")}</Button>
          {requested.some(item => item?.status === "available") && <Button type="button" disabled={action.pending} onClick={install}>{t("提交安装")}</Button>}
          <Button type="button" variant="primary" disabled={action.pending || !ready}
            onClick={() => void action.act(() => save({ ...progress, step: "configure" }))}>{t("配置提供方")}</Button>
        </>} />
    </SectionPanel>}
  </PageShell>;
}

const states: Record<string, string> = {
  available: "待提交", installed: "已启用", checking: "正在检查", pending_approval: "等待审批", rejected: "未获批准", unconfirmed: "等待确认结果", inactive: "已停用", unavailable: "暂不可用",
};
