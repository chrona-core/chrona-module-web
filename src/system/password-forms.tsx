import { translate as t, useTranslation } from "../locale";
import { ControlInput as ShadcnInput } from "../controls";
import { Button as ShadcnButton } from "../controls";
import { useId, useRef, useState, type FormEvent } from "react";
import { Dialog, useConfirmation } from "../overlays";
import { useUnsavedChanges } from "../router";
import { useAction } from "./action";
import type { LoginMode } from "./types";

function passwordError(password: string, confirmation: string) {
  if (password.length < 10 || password.length > 256) return t("密码长度应为 10–256 个字符。");
  if (password !== confirmation) return t("两次输入的密码不一致。");
  return "";
}
function NewPasswordFields({ disabled }: { disabled: boolean }) {
  const t = useTranslation(), hint = useId();
  return <>
    <label>{t("新密码")}<ShadcnInput name="password" type="password" autoComplete="new-password" aria-describedby={hint} required minLength={10} maxLength={256} disabled={disabled} /></label>
    <p id={hint} className="muted">{t("请使用 10–256 个字符的密码。")}</p>
    <label>{t("确认新密码")}<ShadcnInput name="confirmPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={256} disabled={disabled} /></label>
  </>;
}
export function LoginForm({ props: { mode = "login" } }: { props: { mode?: LoginMode } }) {
  const t = useTranslation();
  const action = useAction(), errorId = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void action.act(async () => {
      if (mode === "bootstrap") { await action.call("auth-status", { accessKey: String(values.get("accessKey") ?? "").trim() }); return; }
      const password = String(values.get("password") ?? "");
      if (mode === "setup") {
        const error = passwordError(password, String(values.get("confirmPassword") ?? ""));
        if (error) throw new Error(error);
      }
      await action.call(mode === "setup" ? "auth-setup" : "login", { password });
    });
  };
  if (mode === "error") return <div className="sign-in-retry">
    {action.error && <p role="alert" className="error">{action.error}</p>}
    <ShadcnButton className="primary" type="button" disabled={action.pending} onClick={() => void action.act(async () => { await action.call("auth-status", {}); })}>
      {action.pending ? t("正在读取登录状态……") : t("重新读取登录状态")}
    </ShadcnButton>
  </div>;
  return <form className="sign-in-form" onSubmit={submit}>
    {mode === "bootstrap" ? <label>{t("原访问密钥")}<ShadcnInput name="accessKey" type="password" autoComplete="off" required disabled={action.pending} /></label>
      : mode === "setup" ? <NewPasswordFields disabled={action.pending} />
      : <label>{t("登录密码")}<ShadcnInput name="password" type="password" autoComplete="current-password" aria-describedby={action.error ? errorId : undefined} required maxLength={256} disabled={action.pending} /></label>}
    {action.error && <p id={errorId} role="alert" className="error">{action.error}</p>}
    <ShadcnButton type="submit" variant="primary" loading={action.pending}>{action.pending ? t(mode === "login" ? "正在登录……" : "处理中……") : mode === "bootstrap" ? t("验证原访问授权") : mode === "setup" ? t("设置密码并登录") : t("登录")}</ShadcnButton>
  </form>;
}
export function LoginPasswordSettings({ onClose }: { onClose?: () => void } = {}) {
  const t = useTranslation();
  const action = useAction(), [message, setMessage] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  const confirm = useConfirmation();
  const [dirty, setDirty] = useState(false);
  const hasInput = () => Array.from(ref.current?.querySelectorAll("input") ?? []).some(input => input.value !== "");
  useUnsavedChanges(Boolean(onClose && (dirty || action.pending)));
  const close = async () => {
    if (action.pending) return;
    if (hasInput() && !await confirm({ title: t("放弃未保存的修改？"), message: t("当前页面有未保存的修改，离开后这些修改将会丢失。"), cancel: t("继续编辑"), action: t("放弃修改并离开"), danger: true })) return;
    onClose?.();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget, values = new FormData(form);
    setMessage("");
    void action.act(async () => {
      const password = String(values.get("password") ?? "");
      const error = passwordError(password, String(values.get("confirmPassword") ?? ""));
      if (error) throw new Error(error);
      await action.call("auth-password", { currentPassword: String(values.get("currentPassword") ?? ""), password });
      form.reset();
      setDirty(false);
      setMessage(t("登录密码已更新。其他浏览器的登录已失效，当前浏览器保持登录。"));
    });
  };
  const form = <form ref={ref} onInput={() => setDirty(hasInput())} onSubmit={submit}>
    <label>{t("当前密码")}<ShadcnInput name="currentPassword" type="password" autoComplete="current-password" required maxLength={256} disabled={action.pending} /></label>
    <NewPasswordFields disabled={action.pending} />
    {message ? <p role="status" className="ok">{message}</p> : null}
    {action.error ? <p role="alert" className="error">{action.error}</p> : null}
    <div className="row ui-dialog-actions">
      {onClose && <ShadcnButton type="button" variant="outline" disabled={action.pending} onClick={() => void close()}>{t("取消")}</ShadcnButton>}
      <ShadcnButton type="submit" variant="primary" loading={action.pending}>{action.pending ? t("正在更新……") : t("更新登录密码")}</ShadcnButton>
    </div>
  </form>;
  return onClose ? <Dialog open title={t("修改登录密码")} closeLabel={t("关闭")} onClose={() => void close()}>
    {form}
  </Dialog> : form;
}
