import { useTranslation } from "../locale";
import { Alert } from "../steward-ui";
import { KeyRound } from "lucide-react";
import { LoginForm } from "./password-forms";
import type { LoginMode } from "./types";
export type { LoginMode } from "./types";
export function LoginPage({ message, messageValues, mode = "login" }: { message?: string; messageValues?: Record<string, unknown>; mode?: LoginMode }) {
  const t = useTranslation();
  const descriptions = {
    login: t("请输入登录密码。"),
    setup: t("首次使用，请设置登录密码。此后使用密码登录。"),
    "setup-link": t("请打开安装终端显示的首次设置链接。"),
    bootstrap: t("设置首个密码需要原访问授权。可输入已有的访问密钥以完成首次设置；仅用于这次授权。"),
    error: t("无法读取登录状态，请重试。"),
  };
  return (
    <section className="sign-in" aria-labelledby="sign-in-title">
      <header className="sign-in-heading">
        <span className="sign-in-icon"><KeyRound aria-hidden="true" size={22} /></span>
        <h1 id="sign-in-title">{mode === "setup" || mode === "bootstrap" || mode === "setup-link" ? t("设置登录密码") : t("登录 Chrona")}</h1>
        {message ? <Alert>{t(message, messageValues)}</Alert> : <p>{descriptions[mode]}</p>}
      </header>
      {mode === "setup-link" ? <ol>
        <li>{t("先停止 Chrona。后台服务可用 chrona service stop 停止。")}</li>
        <li>{t("运行以下命令，然后打开新链接。")} <code>chrona setup --login-link</code></li>
      </ol> : <LoginForm props={{ mode }} />}
    </section>
  );
}
