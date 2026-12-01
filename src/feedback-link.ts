import { pageHref } from "./system/registered-pages";

export function feedbackHref(target: Parameters<typeof pageHref>[0], page: { moduleId: string; hash: string } | null | undefined, location: URL) {
  const context = new URLSearchParams();
  for (const name of ["conversation", "task", "tab", "module"]) {
    const value = location.searchParams.get(name);
    if (value !== null) context.set(name, value);
  }
  const feedback = new URLSearchParams({ report: "1", feedbackPage: location.pathname + (context.size ? `?${context}` : "") });
  if (page) {
    feedback.set("feedbackApp", page.moduleId);
    feedback.set("feedbackVersion", page.hash);
  }
  return `${pageHref(target)}?${feedback}`;
}
