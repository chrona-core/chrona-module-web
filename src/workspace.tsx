import { useTranslation } from "./locale";
// Shared React primitives; applications own their state and operations.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Time } from "./display";
import { Button } from "./controls";
import { Tabs } from "@base-ui/react/tabs";

type Props<P> = P & { children?: ReactNode };
export type WorkspaceProps = { sidebarLabel?: string; mainLabel?: string; sidebarOpen?: boolean; onSidebarOpenChange?: (open: boolean) => void; mobileSidebarOpen?: boolean; onMobileSidebarOpenChange?: (open: boolean) => void; toolbar?: "hidden" | "desktop"; breadcrumb?: string; title?: string; description?: string };
function WorkspaceBrand({ title, description }: Pick<WorkspaceProps, "title" | "description">) {
  if (!title && !description) return null;
  return <div className="workspace-brand">{title ? <div className="workspace-brand-title">{title}</div> : null}{description ? <p>{description}</p> : null}</div>;
}
function useSidebarOpen(value?: boolean, onChange?: (open: boolean) => void) {
  const [local, setLocal] = useState(value ?? true);
  useEffect(() => { setLocal(value ?? true); }, [value]);
  const update = (next: boolean) => { setLocal(next); onChange?.(next); };
  return [local, update] as const;
}
function useWorkspaceSidebar(props: WorkspaceProps) {
  const [desktop, setDesktop] = useSidebarOpen(props.sidebarOpen, props.onSidebarOpenChange);
  const [mobile, setMobile] = useSidebarOpen(props.mobileSidebarOpen, props.onMobileSidebarOpenChange);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)"), update = () => setNarrow(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const separateMobile = narrow && props.mobileSidebarOpen !== undefined;
  const open = separateMobile ? mobile : desktop;
  const change = separateMobile ? setMobile : setDesktop;
  return { open, toggle: () => change(!open) };
}
export function Workspace({ children, sidebar, ...props }: Props<WorkspaceProps> & { sidebar?: ReactNode }) {
  const t = useTranslation();
  const { sidebarLabel = t("列表"), mainLabel = t("内容") } = props;
  const id = useId(), root = useRef<HTMLDivElement>(null), main = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const { open, toggle: toggleSidebar } = useWorkspaceSidebar(props);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (!open && active instanceof Element && root.current?.querySelector("aside")?.contains(active)) {
      if (window.matchMedia("(max-width: 767px)").matches) main.current?.focus({ preventScroll: true });
      else toggle.current?.focus({ preventScroll: true });
    }
  }, [open]);
  return <div ref={root} className={`renderer-workspace ${open ? "sidebar-open" : "sidebar-closed"}`} data-toolbar={props.toolbar}>
    {props.toolbar !== "hidden" && <div className="workspace-toolbar"><Button variant="ghost" ref={toggle} type="button" aria-expanded={open} aria-controls={id} onClick={toggleSidebar}>
      <span className="workspace-toggle-icon" aria-hidden="true">☷</span><span className="workspace-desktop-label">{t(open ? "收起{{sidebar}}" : "显示{{sidebar}}", { sidebar: sidebarLabel })}</span>
      <span className="workspace-mobile-label">{open ? t("进入{{value1}}", { value1: mainLabel }) : t("返回{{value1}}", { value1: sidebarLabel })}</span>
    </Button><span className="workspace-breadcrumb">{props.breadcrumb}</span></div>}
    <div className="workspace-panes">
      <aside id={id} className="workspace-sidebar" aria-label={sidebarLabel} hidden={!open}>
        <WorkspaceBrand title={props.title} description={props.description} />
        {sidebar}
      </aside>
      <div ref={main} className="workspace-main" role="region" aria-label={mainLabel} tabIndex={-1}>{children}</div>
    </div>
  </div>;
}

export type WorkspaceHeaderProps = { title: string; subtitle?: string; status?: string; statusTone?: "neutral" | "success" | "warning" | "danger" };
export function WorkspaceHeader({ children, ...props }: Props<WorkspaceHeaderProps>) {
  return <div className="renderer-workspace-header">
    <div className="renderer-workspace-header-main">
      <h1>{props.title}</h1>
      {props.status || props.subtitle ? <div className="workspace-summary">{props.status ? <span className={`workspace-status status-${props.statusTone ?? "neutral"}`}>{props.status}</span> : null}{props.subtitle ? <span>{props.subtitle}</span> : null}</div> : null}
    </div>
    {children}
  </div>;
}

export type ViewTabsProps = { items: { value: string; label: string }[]; value?: string; onChange?: (value: string) => void };
export function ViewTabs(props: Props<ViewTabsProps>) {
  const t = useTranslation();
  const [local, setLocal] = useState(props.value);
  const value = props.value ?? local ?? props.items[0]?.value;
  const select = (next: string) => { setLocal(next); props.onChange?.(next); };
  return <Tabs.Root value={value} onValueChange={next => select(String(next))} className="contents">
    <Tabs.List activateOnFocus className="renderer-view-tabs rounded-none bg-transparent p-0" aria-label={t("内容视图")}>
      {props.items.map(item => <Tabs.Tab key={item.value} value={item.value}>{item.label}</Tabs.Tab>)}
    </Tabs.List>
  </Tabs.Root>;
}

export type ComposerProps = { hint?: string; footnote?: string; disabled?: boolean; onSubmit: () => void; actions?: ReactNode };
export function Composer({ children, ...props }: Props<ComposerProps>) {
  return <div className="renderer-composer-wrap"><div className="renderer-composer" onKeyDown={event => {
    if (props.disabled || event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !(event.target instanceof HTMLTextAreaElement)) return;
    event.preventDefault(); props.onSubmit();
  }}>
    <div className="composer-input">{children}</div>
    <div className="composer-tools">{props.hint ? <span className="composer-hint">{props.hint}</span> : null}<div className="composer-actions">{props.actions}</div></div>
  </div>{props.footnote ? <div className="composer-footnote">{props.footnote}</div> : null}</div>;
}

export type PanelProps = { tone?: "default" | "question" | "muted" };
export function Panel({ children, ...props }: Props<PanelProps>) {
  return <div className={`renderer-panel panel-${props.tone ?? "default"}`}>{children}</div>;
}

export type ScrollAreaProps = {
  label?: string; follow?: boolean;
  /** When supplied, only changes to this key signal new content while scrolled up. */
  contentKey?: string;
  initialScrollTop?: number;
  followThreshold?: number;
  followKey?: string;
  onJumpToLatest?: () => void;
  onLeave?: (scrollTop: number | undefined) => void;
};
export function ScrollArea({ children, ...props }: Props<ScrollAreaProps>) {
  const t = useTranslation();
  const viewport = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  const saved = useRef({ top: props.initialScrollTop ?? 0, pinned: !!props.follow && props.initialScrollTop === undefined, height: 0, bottom: 0 });
  const leave = useRef(props.onLeave);
  useLayoutEffect(() => { leave.current = props.onLeave; });
  useLayoutEffect(() => () => {
    const { pinned, top } = saved.current;
    leave.current?.(pinned ? undefined : top);
  }, []);
  const [unread, setUnread] = useState(false);
  const [away, setAway] = useState(props.initialScrollTop !== undefined);
  function recordScroll(view: HTMLElement) {
    const state = saved.current;
    const bottom = view.scrollHeight - view.clientHeight;
    // The next chunk can arrive between dragging to the old end and scroll delivery.
    const reachedPreviousEnd = view.scrollTop > state.top && view.scrollTop >= state.bottom - 1;
    const gap = bottom - view.scrollTop;
    state.pinned = gap <= 1 || gap < (props.followThreshold ?? 0) || reachedPreviousEnd;
    view.toggleAttribute('data-following', !!props.follow && state.pinned);
    state.top = view.scrollTop;
    setAway(!state.pinned);
    if (state.pinned) setUnread(false);
  }
  const followKey = useRef(props.followKey);
  useLayoutEffect(() => {
    if (!props.follow || !props.followKey) return;
    // The virtualizer can commit new heights again before the first resize notification.
    const view = viewport.current!;
    if (props.followKey === followKey.current) {
      if (!saved.current.pinned || view.scrollTop !== saved.current.top || view.scrollHeight - view.clientHeight <= view.scrollTop + 1) return;
    }
    followKey.current = props.followKey;
    pinToEnd();
  });
  function pinToEnd() {
    const view = viewport.current!;
    saved.current.pinned = true;
    view.toggleAttribute('data-following', true);
    view.scrollTop = view.scrollHeight;
    saved.current.top = saved.current.bottom = view.scrollTop;
    setUnread(false);
    setAway(false);
  }
  const key = useRef(props.contentKey);
  useLayoutEffect(() => {
    if (props.follow && !saved.current.pinned && key.current !== undefined && props.contentKey !== key.current) setUnread(true);
    key.current = props.contentKey;
  }, [props.contentKey, props.follow]);
  useLayoutEffect(() => {
    const view = viewport.current!, body = content.current!;
    const update = () => {
      // Hidden mobile panes keep their DOM, draft and reading position.
      if (!view.clientHeight) return;
      const previous = saved.current;
      const height = body.scrollHeight;
      const bottom = view.scrollHeight - view.clientHeight;
      // ResizeObserver can run first. Ignore offsets clamped by a shrinking pane.
      if (props.follow && previous.height && view.scrollTop !== previous.top && previous.top <= bottom) recordScroll(view);
      view.toggleAttribute('data-following', !!props.follow && previous.pinned);
      previous.bottom = bottom;
      const target = props.follow && previous.pinned ? bottom : previous.top;
      if (view.scrollTop !== target) view.scrollTop = target;
      if (key.current === undefined && props.follow && !previous.pinned && previous.height && height !== previous.height) setUnread(true);
      // A loading placeholder can clamp a restored offset before the messages arrive.
      if (previous.pinned || view.scrollTop >= target) previous.top = view.scrollTop;
      previous.height = height;
    };
    update();
    const observer = new ResizeObserver(update); observer.observe(body, { box: "border-box" }); observer.observe(view);
    return () => {
      observer.disconnect();
      // A retained tab can reconnect with a reset DOM offset. Restore before tracking resizes again.
      saved.current.height = 0;
    };
  }, [props.follow, props.followThreshold]);
  const follow = () => {
    pinToEnd();
    if (props.onJumpToLatest) props.onJumpToLatest();
    else viewport.current!.focus({ preventScroll: true });
  };
  return <div className="renderer-scroll-shell">
    <div ref={viewport} className="renderer-scroll-area" role="region" aria-label={props.label ?? t("可滚动内容")} tabIndex={0} onScroll={() => {
      const view = viewport.current!;
      // A resize can hide the mobile pane; retain both its offset and follow preference.
      if (!view.clientHeight) return;
      // A scroll event queued by our own previous bottom write can arrive after more output.
      if (!saved.current.pinned || view.scrollTop !== saved.current.top) recordScroll(view);
    }}><div ref={content} className="renderer-scroll-content">{children}</div></div>
    {props.follow && (unread || away) ? <Button variant="outline" type="button" className="scroll-new-content" onClick={follow}>{t(unread ? "有新内容 · 跳到最新" : "跳到最新")}</Button> : null}
  </div>;
}

export type MessageProps = { author: string; time?: string; tone?: "default" | "user" | "notice"; actions?: ReactNode };
export function Message({ children, ...props }: Props<MessageProps>) {
  return <article className={`renderer-message message-${props.tone ?? "default"}`} aria-label={props.author}>
    <div className="message-meta"><span className="message-avatar" aria-hidden="true" hidden>{Array.from(props.author)[0]}</span><strong>{props.author}</strong>{props.time ? <Time value={props.time} /> : null}{props.actions ? <span className="message-actions">{props.actions}</span> : null}</div>
    <div className="message-content">{children}</div>
  </article>;
}

type DiffKind = "hunk" | "add" | "remove" | "context";
type DiffRange = { old: number; next: number; oldLeft: number; nextLeft: number };
function diffKind(line: string, inHunk: boolean, heading: boolean): DiffKind {
  if (heading) return "hunk";
  if (!inHunk) return "context";
  if (line.startsWith("+")) return "add";
  if (line.startsWith("-")) return "remove";
  return "context";
}
function diffNumbers(line: string, kind: DiffKind, range: DiffRange | null) {
  if (!range || !/^[ +-]/.test(line)) return { before: "", after: "" };
  const before = kind === "add" ? "" : range.old++, after = kind === "remove" ? "" : range.next++;
  if (before !== "") range.oldLeft--; if (after !== "") range.nextLeft--;
  return { before, after };
}
export type CodeDiffProps = { filename?: string; diff: string };
export function CodeDiff(props: Props<CodeDiffProps>) {
  const t = useTranslation();
  // A dynamic prop is empty until its data source resolves.
  const diff = props.diff || "";
  let range: DiffRange | null = null, added = 0, removed = 0;
  const lines = diff.split(/\r?\n/).map((line, index) => {
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) range = { old: Number(hunk[1]), oldLeft: Number(hunk.at(2) ?? 1), next: Number(hunk[3]), nextLeft: Number(hunk.at(4) ?? 1) };
    else if (/^(diff |index )/.test(line)) range = null;
    const kind = diffKind(line, !!range, !!hunk), { before, after } = diffNumbers(line, kind, range);
    added += Number(kind === "add"); removed += Number(kind === "remove");
    if (range && range.oldLeft <= 0 && range.nextLeft <= 0) range = null;
    return <span className={`diff-line diff-${kind}`} key={index}><span className="diff-number" aria-hidden="true">{before}</span><span className="diff-number" aria-hidden="true">{after}</span><span>{line || " "}</span>{"\n"}</span>;
  });
  return <figure className="renderer-diff">
    <figcaption><strong>{props.filename ?? t("变更")}</strong><span>{t("新增 {{added}} · 删除 {{removed}}", { added, removed })}</span></figcaption>
    {diff ? <div className="diff-viewport" role="region" aria-label={t("{{filename}}变更", { filename: props.filename ?? t("代码") })} tabIndex={0}><pre><code>{lines}</code></pre></div> : <p className="muted">{t("暂无变更")}</p>}
  </figure>;
}

export type ActionOptionProps = { label: string; description?: string; selected?: boolean; disabled?: boolean; compact?: boolean };
export function ActionOption(props: Props<ActionOptionProps> & { onClick?: () => void }) {
  return <Button variant="outline" type="button" className={`renderer-action-option${props.compact ? " option-compact" : ""}`} aria-pressed={props.selected} disabled={!!props.disabled} onClick={props.onClick}>
    <span className="option-label">{props.label}</span>{props.description ? <span className="option-description">{props.description}</span> : null}
    {props.selected ? <span className="option-selected" aria-hidden="true">✓</span> : null}
  </Button>;
}
