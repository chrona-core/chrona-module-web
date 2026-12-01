import { Disclosure } from "../controls";
import { useConfirmation } from "../overlays";
import { translate as t, useTranslation } from "../locale";
import { Textarea as ShadcnTextarea } from "../controls";
import { Button as ShadcnButton } from "../controls";
import { useState } from "react";
import { useAction } from "./action";
import { toolLabel, type Tool } from "./detail-types";

export function settingValue(type: string, value: string, checked: boolean) { return type === "boolean" ? checked : type === "number" ? Number(value) : value; }
export function toolArguments(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(t("参数必须是 JSON 对象。"));
  return value as Record<string, unknown>;
}
export function ToolContract({ props: { tool } }: { props: { tool: Tool } }) {
  const t = useTranslation();
  return <Disclosure title={<>{toolLabel(tool)} · {tool.description}</>}>
    <p className="muted">{tool.idempotent ? t("声明为幂等操作") : t("未声明为幂等操作")}{tool.retry ? ` · ${tool.retry}` : ""}</p>
    <strong>{t("输入合同")}</strong><pre>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
    {tool.outputSchema ? <><strong>{t("输出合同")}</strong><pre>{JSON.stringify(tool.outputSchema, null, 2)}</pre></> : null}
    {tool.examples?.length ? <><strong>{t("示例")}</strong><pre>{JSON.stringify(tool.examples, null, 2)}</pre></> : null}
    {tool.sideEffects?.length ? <p>{t("副作用：")}{tool.sideEffects.join("；")}</p> : null}
    {tool.errors?.length ? <><strong>{t("可能的错误")}</strong><pre>{JSON.stringify(tool.errors, null, 2)}</pre></> : null}
  </Disclosure>;
}
export function ToolForm({ props: { tool } }: { props: { tool: Tool } }) {
  const t = useTranslation();
  const confirm = useConfirmation();
  const action = useAction(), [result, setResult] = useState<string | null>(null), [args, setArgs] = useState("{}");
  return <form onSubmit={event => {
    event.preventDefault();
    void action.act(async () => {
      const input = toolArguments(args);
      if (!tool.idempotent && !(await confirm({ title: t("执行 {{value1}}？", { value1: toolLabel(tool) }) }))) return;
      setResult(t("执行中……"));
      const output = await action.call("call", { target: tool.target, args: input });
      setResult(output === undefined ? t("未返回结果，请查看状态后再决定是否重试。") : JSON.stringify(output, null, 2));
    });
  }}><label>{toolLabel(tool)} {t("参数（JSON 对象）")}<ShadcnTextarea rows={5} value={args} spellCheck={false} onChange={event => setArgs(event.target.value)} /></label>
    <ShadcnButton type="submit" className="primary" disabled={action.pending}>{t("执行")} {toolLabel(tool)}</ShadcnButton>
    {result !== null || action.error ? <pre role={action.error ? "alert" : "status"} className={action.error ? "error" : undefined}>{action.error || result}</pre> : null}
  </form>;
}
