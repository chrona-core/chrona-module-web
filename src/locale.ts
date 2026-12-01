import { useSyncExternalStore } from "react";
import { createInstance } from "i18next";
import english from "./locales/en.json";

export type Locale = "zh-CN" | "en";
export type LanguagePreference = "browser" | Locale;
const storageKey = "chrona.web.language";
const preferences = new Set(["browser", "zh-CN", "en"]);
const browser = typeof window !== "undefined" && typeof document !== "undefined";
let preference: LanguagePreference = "browser";
if (browser) {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && preferences.has(saved)) preference = saved as LanguagePreference;
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "language_read_failed", error: String(error) }));
  }
}

function resolveLocale(): Locale {
  if (preference !== "browser") return preference;
  if (!browser) return "zh-CN";
  for (const language of navigator.languages) {
    const base = language.split("-")[0]?.toLowerCase();
    if (base === "zh") return "zh-CN";
    if (base === "en") return "en";
  }
  return "en";
}

let locale = resolveLocale();
const i18n = createInstance();
void i18n.init({
  lng: locale,
  fallbackLng: "zh-CN",
  resources: { en: { translation: english }, "zh-CN": { translation: {} } },
  initAsync: false,
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false, skipOnVariables: true },
});

const subscribers = new Set<() => void>();
export const getLocale = () => locale;
export const getLanguagePreference = () => preference;
function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
function updateLocale() {
  locale = resolveLocale();
  document.documentElement.lang = locale;
  for (const listener of subscribers) listener();
}
if (browser) {
  document.documentElement.lang = locale;
  window.addEventListener("languagechange", updateLocale);
}

export function setLanguagePreference(value: LanguagePreference) {
  preference = value;
  try {
    localStorage.setItem(storageKey, value);
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "language_save_failed", error: String(error) }));
  }
  updateLocale();
}

export const useLocale = () => useSyncExternalStore(subscribe, getLocale, () => "zh-CN" as const);
export const useLanguagePreference = () => useSyncExternalStore(subscribe, getLanguagePreference, () => "browser" as const);
export function subscribeLocale(listener: (value: Locale) => void) {
  let previous = locale;
  return subscribe(() => {
    if (previous === locale) return;
    previous = locale;
    try {
      listener(locale);
    } catch (error) {
      console.error(JSON.stringify({ component: "web", event: "locale_listener_failed", error: String(error) }));
    }
  });
}

export function translate(message: string, values?: Record<string, unknown>) {
  return i18n.t(message, { lng: locale, defaultValue: message, replace: values, nest: false });
}

export function useTranslation() {
  useLocale();
  return translate;
}
