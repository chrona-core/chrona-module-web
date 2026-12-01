import { Languages } from "lucide-react";
import { Select } from "./ui";
import { setLanguagePreference, useLanguagePreference, useTranslation, type LanguagePreference } from "./locale";

export function LanguageSelect() {
  const t = useTranslation();
  const preference = useLanguagePreference();
  return <Select label={t("语言")} className="shell-language" icon={<Languages size={17} aria-hidden="true" />}
    value={preference} onChange={value => setLanguagePreference(value as LanguagePreference)}
    options={[{ value: "browser", label: t("跟随浏览器") }, { value: "zh-CN", label: "简体中文" }, { value: "en", label: "English" }]} />;
}
