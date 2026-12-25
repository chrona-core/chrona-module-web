import type { FieldOrigin } from "../../declarative-settings";
import { useTranslation } from "../locale";

const names: Record<string, string> = { literal: "固定值", default: "默认值", inherited: "继承值", expression: "表达式" };

export function SettingSource({ origin, value }: { origin?: FieldOrigin; value?: unknown }) {
  const t = useTranslation();
  if (!origin) return null;
  const derived = origin.kind === "expression" || origin.kind === "inherited";
  const code = origin.kind === "expression" && (value === null || typeof value !== "object") && origin.expression;
  return <span className="ui-setting-desc" style={{ display: "block", overflowWrap: "anywhere" }}>
    <span title={origin.path}>{t(names[origin.kind] ?? origin.kind)}</span>
    {derived && <> · {origin.path}{origin.line && `:${origin.line}`} {code && <code>{code}</code>}</>}
  </span>;
}
