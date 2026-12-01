import { Disclosure } from "../controls";
import { useTranslation } from "../locale";
import { useEffect, useState } from "react";
import { useAction } from "./action";
import { Time } from "../display";
type TranscriptItem = { kind: string; text: string; tool?: string; args?: string; error?: boolean };
export function Transcript({ session, open }: { session: string; open: boolean }) {
  const t = useTranslation();
  const action = useAction(), [expanded, setExpanded] = useState(open), [items, setItems] = useState<TranscriptItem[] | null>(null);
  useEffect(() => {
    if (!expanded || items !== null) return;
    let stopped = false;
    void action.act(async () => { const result = await action.call("transcript", { id: session }) as TranscriptItem[]; if (!stopped) setItems(result); });
    return () => { stopped = true; };
  }, [expanded, session]);
  return <Disclosure open={expanded} onOpenChange={setExpanded} title={t("过程")}><div className="transcript">{action.error ? <p className="error">{action.error}</p> : items === null ? <p className="muted">{t("加载中……")}</p> : items.length ? items.map((item, i) => item.kind === "text" ? <p key={i}>{item.text}</p> : item.kind === "tool" ? <p key={i} className="muted">▶ <code>{item.tool}</code> {item.args}</p> : <pre key={i} className={item.error ? "error" : undefined}>{item.text || t("（无输出）")}</pre>) : <p className="muted">{t("还没有过程记录。")}</p>}</div></Disclosure>;
}
export function SessionWork({ props }: { props: { session: { id: string; createdAt: string; status: string }; open: boolean } }) {
  const t = useTranslation();
  return <div id={`session-${props.session.id}`}><Time value={props.session.createdAt} /> · {props.session.status === "active" ? t("进行中") : t("已结束")} <Transcript session={props.session.id} open={props.open} /></div>;
}
