import { useId, useState } from "react";
import { useLocale } from "../locale";
import { SectionPanel, Select } from "../ui";
import { Button, ControlInput } from "../controls";
import { SettingRow } from "../steward-ui";
import { useAction } from "./action";
import { useQuery } from "./query";

type Preferences = { source: string; autoCheck: boolean; autoDownload: boolean; autoInstall: boolean };
type Status = { preferences: Preferences; phase: string; current: { version: string } };
export function UpdateSettings() {
  const query = useQuery<Status>("kernel-update");
  if (!query.data?.preferences) return null;
  return <PreferencesForm key={JSON.stringify(query.data.preferences)} status={query.data} />;
}
function PreferencesForm({ status }: { status: Status }) {
  const zh = useLocale() === "zh-CN", id = useId(), action = useAction();
  const t = (en: string, cn: string) => zh ? cn : en;
  const [source, setSource] = useState(status.preferences.source);
  const [kind, setKind] = useState(source === "official" ? "official" : source.startsWith("file:") ? "file" : "http");
  const [mode, setMode] = useState(status.preferences.autoInstall ? "install" : status.preferences.autoDownload ? "download" : status.preferences.autoCheck ? "check" : "manual");
  const [saved, setSaved] = useState(false);
  const official = kind === "official";
  const option = (value: string, label: string) => ({ value, label });
  function save() {
    setSaved(false);
    void action.act(async () => {
      await action.call("update-source", { source: official ? "official" : source.trim(), autoCheck: mode !== "manual",
        autoDownload: mode === "download" || mode === "install", autoInstall: mode === "install" });
      setSaved(true);
    });
  }
  return <SectionPanel title={t("System update", "系统更新")} subtitle={`Chrona ${status.current.version}`} flush>
    {status.phase === "unsupported" ? <SettingRow label={t("Installation", "安装方式")}>{t("Managed externally", "由外部管理")}</SettingRow> :
      <form className="ui-setting-list" onSubmit={event => { event.preventDefault(); save(); }}>
        <SettingRow label={t("Update source", "更新来源")} description={official ? t("Official stable releases", "官方稳定版") :
          t("Use a trusted folder or signing key configured on this device.", "需要设备管理员预先信任本地目录或开发签名公钥。") }>
          <Select label={t("Update source", "更新来源")} hideLabel value={kind} disabled={action.pending} onChange={value => {
            setKind(value); setSource(value === "official" ? value : ""); setSaved(false);
            if (mode === "install") setMode("check");
          }} options={[option("official", t("Official", "官方源")), option("file", t("Local folder", "本地目录")), option("http", t("Custom URL", "自定义地址"))]} />
          {!official && <ControlInput id={id} aria-label={t("Source URL", "更新源地址")} type="url" required maxLength={1024} disabled={action.pending}
            pattern={kind === "file" ? "file:///.*" : "https?://.+"} placeholder={kind === "file" ? "file:///srv/chrona/releases" : "http://nikki:8080/"}
            value={source} onChange={event => { setSource(event.target.value); setSaved(false); }} />}
        </SettingRow>
        <SettingRow label={t("Update policy", "更新方式")} description={t("Review builds and install them in the Store.", "在应用商店查看版本并确认安装。") }>
          <Select label={t("Update policy", "更新方式")} hideLabel disabled={action.pending} value={mode} onChange={value => { setMode(value); setSaved(false); }} options={[
            option("manual", t("Manual", "手动检查")), option("check", t("Check daily", "每天检查")), option("download", t("Download automatically", "自动下载")),
            ...(official ? [option("install", t("Install when idle", "空闲时自动安装并重启"))] : []),
          ]} />
          <div className="row"><Button type="submit" size="sm" variant="primary" loading={action.pending}>{t("Save update preferences", "保存更新设置")}</Button>
            {action.error ? <span role="alert">{action.error}</span> : saved && <span role="status">{t("Saved", "已保存")}</span>}
          </div>
        </SettingRow>
      </form>}
  </SectionPanel>;
}
