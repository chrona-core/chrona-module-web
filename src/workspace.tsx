import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { MessageScroller as Scroller } from "@shadcn/react/message-scroller";
import { useTranslation } from "./locale";
// Shared React primitives; applications own their state and operations.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type RefObject, type ReactNode } from "react";
import { Time } from "./display";
import { Button, InputGroup, InputGroupAddon } from "./controls";
import { Tabs } from "@base-ui/react/tabs";

type Props<P> = P & { children?: ReactNode };
// Only the selected decoration moves. Keep links, focus and scroll offsets in place.
export function useSelectionMotion(root: RefObject<HTMLElement | null>, selector: string, key: string, horizontal = false) {
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const item = root.current?.querySelector<HTMLElement>(selector) ?? null;
    const old = previous.current;
    previous.current = item;
    if (!item || !old?.isConnected || old === item || !old.offsetWidth || !item.offsetWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const axis = horizontal ? 'left' : 'top';
    const delta = old.getBoundingClientRect()[axis] - item.getBoundingClientRect()[axis];
    if (!delta || Math.abs(delta) > (horizontal ? root.current!.clientWidth : root.current!.clientHeight)) return;
    item.style.setProperty(horizontal ? '--indicator-x' : '--indicator-y', delta + 'px');
    item.dataset.indicatorMove = '';
    return () => { delete item.dataset.indicatorMove; };
  }, [key, root, selector, horizontal]);
}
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

export type ComposerProps = { attachments?: ReactNode; hint?: string; footnote?: string; disabled?: boolean; onSubmit: () => void; actions?: ReactNode };
export function Composer({ children, ...props }: Props<ComposerProps>) {
  return <div className="renderer-composer-wrap"><InputGroup className="renderer-composer" onKeyDown={event => {
    if (props.disabled || event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !(event.target instanceof HTMLTextAreaElement)) return;
    event.preventDefault(); props.onSubmit();
  }}>
    <div className="composer-input">{children}</div>
    {props.attachments && <InputGroupAddon align="block-start">{props.attachments}</InputGroupAddon>}
    <InputGroupAddon align="block-end" className="composer-tools">{props.hint ? <span className="composer-hint">{props.hint}</span> : null}<div className="composer-actions">{props.actions}</div></InputGroupAddon>
  </InputGroup>{props.footnote ? <div className="composer-footnote">{props.footnote}</div> : null}</div>;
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
export function ScrollList(props: Props<{ label: string; viewportClassName?: string }>) {
  return <BaseScrollArea.Root className="ui-scroll-root">
    <BaseScrollArea.Viewport className={`ui-scroll-viewport ${props.viewportClassName ?? ''}`} aria-label={props.label}>
      <BaseScrollArea.Content style={{ minWidth: 0 }}>{props.children}</BaseScrollArea.Content>
    </BaseScrollArea.Viewport>
    <BaseScrollArea.Scrollbar className="ui-scroll-bar"><BaseScrollArea.Thumb className="ui-scroll-thumb" /></BaseScrollArea.Scrollbar>
  </BaseScrollArea.Root>;
}
export function ScrollArea(props: Props<ScrollAreaProps>) {
  return <ScrollSurface {...props} />;
}
export function MessageScroller(props: Props<ScrollAreaProps>) {
  // The virtualizer and the saved reading position own offset corrections.
  return <ScrollSurface {...props} messages />;
}
function ScrollSurface({ children, messages, ...props }: Props<ScrollAreaProps> & { messages?: boolean }) {
  const Root = messages ? Scroller.Root : 'div';
  const Viewport = messages ? Scroller.Viewport : 'div';
  const Content = messages ? Scroller.Content : 'div';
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
  const surface = <Root data-slot={messages ? 'message-scroller' : undefined} className="renderer-scroll-shell">
    <Viewport {...(messages && { preserveScrollOnPrepend: false, 'data-slot': 'message-scroller-viewport' })} ref={viewport} className="renderer-scroll-area" role="region" aria-label={props.label ?? t("可滚动内容")} tabIndex={0} onScroll={() => {
      const view = viewport.current!;
      // A resize can hide the mobile pane; retain both its offset and follow preference.
      if (!view.clientHeight) return;
      // A scroll event queued by our own previous bottom write can arrive after more output.
      if (!saved.current.pinned || view.scrollTop !== saved.current.top) recordScroll(view);
    }}><Content data-slot={messages ? 'message-scroller-content' : undefined} ref={content} className="renderer-scroll-content">{children}</Content></Viewport>
    {props.follow && (unread || away) ? <Button variant="outline" type="button" className="scroll-new-content" onClick={follow}>{t(unread ? "有新内容 · 跳到最新" : "跳到最新")}</Button> : null}
  </Root>;
  // Mount the provider below the restoration effect so it initializes first.
  return messages ? <Scroller.Provider autoScroll={false} defaultScrollPosition={props.follow && props.initialScrollTop === undefined ? 'end' : 'start'}>
    {surface}
  </Scroller.Provider> : surface;
}

// Base Nova message, bubble, attachment and code block slots.
export function MessageGroup(props: ComponentProps<'div'>) { return <div data-slot="message-group" {...props} />; }
export function MessageAvatar(props: ComponentProps<'div'>) { return <div data-slot="message-avatar" {...props} />; }
export function MessageHeader(props: ComponentProps<'div'>) { return <div data-slot="message-header" {...props} />; }
export function MessageContent(props: ComponentProps<'div'>) { return <div data-slot="message-content" {...props} />; }
export function MessageFooter(props: ComponentProps<'div'>) { return <div data-slot="message-footer" {...props} />; }
export function BubbleGroup(props: ComponentProps<'div'>) { return <div data-slot="bubble-group" {...props} />; }
export function BubbleContent(props: ComponentProps<'div'>) { return <div data-slot="bubble-content" {...props} />; }
export function BubbleReactions(props: ComponentProps<'div'>) { return <div data-slot="bubble-reactions" {...props} />; }
export function AttachmentGroup(props: ComponentProps<'div'>) { return <div data-slot="attachment-group" {...props} />; }
export function AttachmentMedia(props: ComponentProps<'div'>) { return <div data-slot="attachment-media" {...props} />; }
export function AttachmentContent(props: ComponentProps<'div'>) { return <div data-slot="attachment-content" {...props} />; }
export function AttachmentTitle(props: ComponentProps<'div'>) { return <div data-slot="attachment-title" {...props} />; }
export function AttachmentDescription(props: ComponentProps<'div'>) { return <div data-slot="attachment-description" {...props} />; }
export function AttachmentActions(props: ComponentProps<'div'>) { return <div data-slot="attachment-actions" {...props} />; }
export function CodeBlockHeader(props: ComponentProps<'div'>) { return <div data-slot="code-block-header" {...props} />; }
export function CodeBlockTitle(props: ComponentProps<'div'>) { return <div data-slot="code-block-title" {...props} />; }
export function CodeBlockActions(props: ComponentProps<'div'>) { return <div data-slot="code-block-actions" {...props} />; }
export function CodeBlockFooter(props: ComponentProps<'div'>) { return <div data-slot="code-block-footer" {...props} />; }

export function Bubble({ variant = 'secondary', ...props }: ComponentProps<'div'> & { variant?: 'secondary' | 'outline' | 'default' }) {
  return <div data-slot="bubble" data-variant={variant} {...props} />;
}
export function Attachment({ orientation = 'horizontal', state, ...props }: ComponentProps<'div'> & { orientation?: 'horizontal' | 'vertical'; state?: string }) {
  return <div data-slot="attachment" data-state={state} data-orientation={orientation} {...props} />;
}
export function AttachmentAction(props: ComponentProps<typeof Button>) {
  return <Button data-slot="attachment-action" type="button" variant="ghost" size="icon-sm" {...props} />;
}
export function AttachmentTrigger(props: ComponentProps<typeof Button>) {
  return <Button data-slot="attachment-trigger" type="button" variant="outline" size="sm" {...props} />;
}
export function CodeBlockContent({ children, ...props }: ComponentProps<'pre'>) {
  return <pre data-slot="code-block-content" tabIndex={0} {...props}><code>{children}</code></pre>;
}
export function CodeBlockLine(props: ComponentProps<'span'>) { return <span data-slot="code-block-line" {...props} />; }

// Base Nova Trace, adapted to Web semantic styles.
export function Trace(props: ComponentProps<'div'>) {
  return <div data-slot="trace" className="chat-trace" {...props} />;
}
export function TraceLine({ status, ...props }: ComponentProps<'span'> & { status?: 'running' | 'error' | 'pending' }) {
  return <span data-slot="trace-line" data-status={status} className="chat-trace-line" {...props} />;
}
export function TraceIcon(props: ComponentProps<'span'>) { return <span data-slot="trace-icon" {...props} />; }
export function TraceTitle(props: ComponentProps<'span'>) { return <span data-slot="trace-title" {...props} />; }
export function TraceDescription(props: ComponentProps<'span'>) { return <span data-slot="trace-description" {...props} />; }
export function TraceCollapsible(props: ComponentProps<typeof Collapsible.Root>) {
  return <Collapsible.Root data-slot="trace-collapsible" {...props} />;
}
export function TraceCollapsibleTrigger({ children, ...props }: ComponentProps<typeof Collapsible.Trigger>) {
  return <Collapsible.Trigger data-slot="trace-collapsible-trigger" className="chat-trace-trigger" {...props}>
    {children}<ChevronRight aria-hidden="true" />
  </Collapsible.Trigger>;
}
export function TraceCollapsibleContent(props: ComponentProps<typeof Collapsible.Panel>) {
  return <Collapsible.Panel data-slot="trace-collapsible-content" {...props} />;
}

export type MessageProps = { author: string; time?: string; tone?: "default" | "user" | "notice"; actions?: ReactNode };
export function Message({ children, ...props }: Props<MessageProps>) {
  return <article data-slot="message" data-align={props.tone === 'user' ? 'end' : 'start'} className={`renderer-message message-${props.tone ?? "default"}`} aria-label={props.author}>
    <MessageHeader className="message-meta"><MessageAvatar className="message-avatar" aria-hidden="true" hidden>{Array.from(props.author)[0]}</MessageAvatar><strong>{props.author}</strong>{props.time ? <Time value={props.time} /> : null}{props.actions ? <span className="message-actions">{props.actions}</span> : null}</MessageHeader>
    <MessageContent className="message-content">{props.tone === 'user' ? <Bubble><BubbleContent>{children}</BubbleContent></Bubble> : children}</MessageContent>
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
