import { useConfirmation } from "../overlays";
import { useTranslation } from "../locale";
import { Button as ShadcnButton } from "../controls";
import { useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { DecisionCard } from "../steward-ui";
import { Time } from "../display";
import type { Approval as ApprovalData } from "./types";
import { useAction } from "./action";

type Args = Record<string, unknown>;
export function SystemAction({ props }: { props: { label: string; tool: string; args: Args; confirm?: string; pendingLabel?: string; variant?: "outline"; icon?: ReactNode } }) {
  const t = useTranslation();
  const confirm = useConfirmation();
  const action = useAction(), [note, setNote] = useState("");
  return <div><ShadcnButton type="button" variant={props.variant} disabled={action.pending} onClick={async () => {
    if (props.confirm && !(await confirm({ title: props.confirm }))) return;
    void action.act(async () => {
      const result = await action.call(props.tool, props.args) as { status?: string } | null;
      setNote(result?.status === "pending_approval" ? t("已提交申请。请到首页批准或拒绝。") : t("已收到操作结果，正在刷新状态。"));
      action.refresh();
    });
  }}>{props.icon}{action.pending ? props.pendingLabel ?? t("处理中……") : props.label}</ShadcnButton>{note ? <p role="status">{note}</p> : null}{action.error ? <p role="alert" className="error">{action.error}</p> : null}</div>;
}
export function AppRemoval({ props: { moduleId, name } }: { props: { moduleId: string; name: string } }) {
  const t = useTranslation();
  const action = useAction(), [approvalId, setApprovalId] = useState(""), [approval, setApproval] = useState<ApprovalData | null>(null);
  return <div>
    {approvalId ? <div className="app-removal">
      <p>{t("删除")} {name} {t("及其数据、文件、日程和设置；删除前会自动备份。")}</p>
      {approval ? <Approval props={{ approval, destructive: true }} /> : <p role="status">{t("删除申请已提交，尚未删除。请到")}<a href="/">{t("首页的「待你决定」")}</a>{t("批准或拒绝。")}</p>}
    </div> : <ShadcnButton type="button" variant="danger" className="app-management-remove" disabled={action.pending} onClick={() => void action.act(async () => {
      const result = await action.call("module-remove", { id: moduleId, deleteData: true }) as { approvalId?: string };
      if (!result.approvalId) throw new Error(t("未收到删除申请，请刷新查看待你决定。"));
      setApprovalId(result.approvalId);
      const today = await action.call("today", {}) as { approvals: ApprovalData[] };
      setApproval(today.approvals.find(item => item.id === result.approvalId) ?? null);
    })}><Trash2 size={16} aria-hidden="true" />{t("删除应用及数据")}</ShadcnButton>}
    {action.error ? <p role="alert" className="error">{action.error}</p> : null}
  </div>;
}
export function Approval({ props: { approval, destructive = approval.action === "delete_data", summarize = false } }: {
  props: { approval: ApprovalData; destructive?: boolean; summarize?: boolean };
}) {
  const t = useTranslation();
  const action = useAction(), [result, setResult] = useState("");
  const decide = (decision: string) => void action.act(async () => {
    const resolved = await action.call("resolve", { id: approval.id, decision }) as { status: string };
    let running = "";
    if (approval.moduleId && decision === "approve") {
      try {
        const apps = await action.call("modules", {}) as { id: string; name: string; activeHash?: string }[];
        const app = apps.find(item => item.id === approval.moduleId);
        if (app) running = t(" · {{value1}} 当前版本 {{value2}}", { value1: app.name, value2: String(app.activeHash ?? "").slice(0, 8) });
      } catch (error) { console.error(JSON.stringify({ component: "web", event: "approval_version_failed", error: String(error) })); running = t(" · 当前版本读取失败，请刷新查看"); }
    }
    setResult(`${resolved.status === "denied" ? t("已拒绝") : t("已批准")}：${approval.title}${running}`);
    action.refresh();
  });
  if (result) return <div role="status" className="ok">{result}</div>;
  const summary = summarize ? approval.preview?.split("\n", 3) : undefined;
  return <DecisionCard source={t("审批")} meta={<Time value={approval.createdAt} />} title={approval.title}
    description={<>{approval.detail}{summary?.map(line => <span key={line}><br />{line}</span>)}</>}
    preview={approval.preview && <pre>{approval.preview}</pre>}
    actions={<><ShadcnButton size="sm" variant={destructive ? "danger" : "primary"} loading={action.pending} onClick={() => decide("approve")}>{destructive ? t("确认删除") : t("批准")}</ShadcnButton><ShadcnButton size="sm" variant="outline" disabled={action.pending} onClick={() => decide("deny")}>{t("拒绝")}</ShadcnButton></>}>
    {action.error && <p role="alert" className="error">{action.error}</p>}
  </DecisionCard>;
}
