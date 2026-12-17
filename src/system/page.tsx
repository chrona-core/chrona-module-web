import type { ReactNode } from "react";
import { useTranslation } from "../locale";
import { TodayPage } from "./today";
import { LoginPage, type LoginMode } from "./login";
import { Activity } from "./activity";
import { ModuleStatusPage } from "./module-status-page";
import { AppsPage, type AppsTab } from "./apps";
import { ProviderSettings, Settings } from "./settings";
import { Detail, type DetailRoute } from "./detail";
import { Onboarding } from "./onboarding";

import { Card } from "../ui";
export type SystemParams =
  | { name: "today" | "module-status" | "settings" | "system-apps" | "onboarding" }
  | { name: "apps"; tab?: AppsTab; home?: ReactNode }
  | { name: "providers"; provider: string | null; onboarding?: boolean }
  | { name: "login"; message?: string; messageValues?: Record<string, unknown>; mode?: LoginMode }
  | { name: "activity"; module: string; system?: boolean }
  | { name: "chat-unavailable" | "error"; message: string }
  | ({ name: "app" | "system-app" } & DetailRoute);
export function SystemPage({ params }: { params: SystemParams }) {
  const t = useTranslation();
  switch (params.name) {
    case "today":
      return <TodayPage />;
    case "onboarding":
      return <Onboarding />;
    case "module-status":
      return <ModuleStatusPage />;
    case "apps":
      return <AppsPage tab={params.tab} home={params.home} />;
    case "system-apps":
      return <Activity system />;
    case "settings":
      return <div className="system-settings"><Settings /></div>;
    case "providers":
      return <div className="system-settings"><ProviderSettings selected={params.provider} onboarding={params.onboarding} /></div>;
    case "login":
      return <LoginPage message={params.message} messageValues={params.messageValues} mode={params.mode} />;
    case "activity":
      return <Activity module={params.module} system={params.system} />;
    case "app":
    case "system-app":
      return <Detail route={params} system={params.name === "system-app"} />;
    case "chat-unavailable":
    case "error":
      return (
        <Card title={params.name === "error" ? t("页面暂时无法打开") : t("Chat 暂不可用")}>
          <p role="alert" className="error">
            {params.message}
          </p>
          <a href="/apps">{t("检查应用")}</a>
        </Card>
      );
  }
}
