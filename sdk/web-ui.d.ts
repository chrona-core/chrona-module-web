// Public declarations for the shared Web UI runtime.
import type { ComponentProps, ComponentType, FormEvent, ReactNode, Ref, RefObject } from "react";

export type Locale = "zh-CN" | "en";
export type Args = Record<string, unknown>;
export type ModuleEvent = {
  type: "module.event";
  moduleId: string;
  module: string;
  topic: string;
  payload: unknown;
  at: string;
};
type ModuleModalOptions = { title?: string; description?: string; size?: "md" | "lg" | "xl"; fallbackCopyText?: string };
export type ModuleModalRequest = ModuleModalOptions & { module: string; id: string; props?: Args };
export type ModuleModalSlotRequest = ModuleModalOptions & ModalMatch & { props: ChatFilePreviewInput };
export type ChatFilePreviewInput = {
  path: string; name?: string; providerId?: string; baseDir?: string; startLine?: number; endLine?: number;
};
export type ModalMatch = { slot: "chat.file-preview" };
export type FileHandler = { module: string; id: string; title: string; extensions: string[]; modes: ('preview' | 'edit')[] };
export type InlineMatch =
  | { slot: 'files.open'; extensions: string[]; modes: ('preview' | 'edit')[] }
  | { slot: "chat.markdown-code"; language: string }
  | { slot: "chat.tool-result"; tool: string }
  | { slot: "chat.markdown-table" | "chat.composer-footer" | "chat.turn-footer" | "chat.model-output-footer" | "chat.floating-actions" | "workspace.sidebar" | "files.workspace" };
export type AppsTabMatch = { slot: "apps.tab" | "apps.home" };
export type ChatActionMatch =
  | { slot: "chat.commands"; command: string; conversationAction?: boolean }
  | { slot: "chat.conversation-actions" };
export type ChatAction = {
  key: string; module: string; title: string; command?: string; conversationAction: boolean;
  open(conversationId: string | undefined, offer: (text: string) => void): void;
  isCurrent(): Promise<boolean>;
};
export type PageMatch = InlineMatch | ModalMatch | AppsTabMatch | ChatActionMatch;
export type MarkdownTableInput = {
  slot: "chat.markdown-table";
  headers: string[];
  rows: string[][];
  alignments: ("left" | "center" | "right" | null)[];
};
export type SidebarOptions = {
  workspaceFiles?: { title: string; content: ReactNode };
  conversationId?: string; contextId?: string; drawer?: boolean; onClose(): void;
};
export type WorkspaceInput = { slot: 'files.workspace' } & (
  | { view: 'file'; scope?: string; navigateFile?(path: string): void; file: ChatFilePreviewInput & { run?: { id: string; runId: string } } }
  | { view: 'tree'; activePath?: string; scope: string; label: string; root: string;
      list(relative: string): Promise<{ entries: { name: string; kind: 'file' | 'directory'; ignored?: boolean }[]; truncated: boolean }>;
      review(): void; insert(path: string): void; preview(path: string, name: string, mode?: 'keep' | 'side'): void }
);
export type InlineInput =
  | WorkspaceInput
  | { slot: 'files.open'; module: string; id: string; name: string; mime: string; url?: string; text?: string; mode: 'preview' | 'edit'; onChange?: (draft: string) => void }
  | { slot: "chat.markdown-code"; language: string; source: string }
  | { slot: "chat.tool-result"; tool: string; callId?: string; text: string; error: boolean }
  | MarkdownTableInput
  | { slot: "chat.composer-footer"; conversationId?: string }
  | { slot: "chat.turn-footer"; conversationId?: string; runId: string }
  | { slot: "chat.model-output-footer"; conversationId?: string; runId: string; outputId: string; text: string }
  | { slot: "chat.floating-actions"; conversationId?: string };
export type ModuleRoute = {
  segments: readonly string[];
  query: URLSearchParams;
  navigate(segments: readonly string[], options?: { query?: URLSearchParams; replace?: boolean }): void;
};
export type ModuleHost = {
  eventsDisconnected?: boolean;
  module: string;
  moduleId: string;
  hash: string;
  id: string;
  revision: string;
  /** Registered props. Web sets embedded to true when the page renders in apps.tab. */
  props: Args;
  call<T = unknown>(tool: string, args?: Args): Promise<T>;
  navigate(path: string, replace?: boolean): void;
  route?: ModuleRoute;
  contentUrl(ref: string): string;
  fileUrl(ref: string, download?: boolean): string;
  uploadFile<T = unknown>(ref: string, file: File, signal?: AbortSignal): Promise<T>;
  openSettings?: () => void;
  openModal?: (request: ModuleModalRequest) => void;
  openModalSlot?: (request: ModuleModalSlotRequest) => void;
  closeModal?: () => void;
  chatActions?: readonly ChatAction[];
  offerDraftText?: (text: string) => void;
  renderSidebar?: (options: SidebarOptions) => ReactNode;
  fileHandlers?: FileHandler[];
  renderInline?: (input: InlineInput, fallback: ReactNode) => ReactNode;
};

type QueryBase<T> = {
  isLoading: boolean;
  isFetching: boolean;
  isFetchedAfterMount: boolean;
  isPlaceholderData: boolean;
  refetch: (options?: { throwOnError?: boolean; cancelRefetch?: boolean }) => Promise<QueryResult<T>>;
};
export type QueryResult<T> = QueryBase<T> & (
  | {
      data: undefined;
      error: null;
      isError: false;
      isPending: true;
      isSuccess: false;
      status: "pending";
    }
  | {
      data: T | undefined;
      error: Error;
      isError: true;
      isPending: false;
      isSuccess: false;
      status: "error";
    }
  | {
      data: T;
      error: null;
      isError: false;
      isPending: false;
      isSuccess: true;
      status: "success";
    }
);

export interface MutationOptions<T, V = Args> {
  onSuccess?: (data: T, variables: V, onMutateResult?: unknown, context?: unknown) => unknown;
  onError?: (error: Error, variables: V, onMutateResult?: unknown, context?: unknown) => unknown;
  onSettled?: (data: T | undefined, error: Error | null, variables: V, onMutateResult?: unknown, context?: unknown) => unknown;
  retry?: boolean | number | ((failureCount: number, error: Error) => boolean);
}

export type MutationResult<T, V = Args> = {
  data: T | undefined;
  isIdle: boolean;
  isPending: boolean;
  isSuccess: boolean;
  status: "idle" | "pending" | "error" | "success";
  variables: V | undefined;
  mutate: (args: V, options?: MutationOptions<T, V>) => void;
  mutateAsync: (args: V, options?: MutationOptions<T, V>) => Promise<T>;
  reset: () => void;
} & ({ isError: true; error: Error } | { isError: false; error: null });

export type PendingReceipt = { requestKey: string; tool: string; args: Args };

export declare const defineChronaPage: <P = Record<string, unknown>>(component: ComponentType<P>) => ComponentType<P>;
export declare function useModuleHost(): ModuleHost;
export declare function useModuleRoute(): ModuleRoute;
export declare function InlineRenderer(props: { input: InlineInput; fallback?: ReactNode }): ReactNode;
export declare function useModuleModal(): Pick<ModuleHost, "openModal" | "openModalSlot" | "closeModal">;
export declare function useLocale(): Locale;
export declare function useModuleTranslation<Key extends string>(dictionary: { en: Record<Key, string>; "zh-CN"?: Partial<Record<Key, string>> }): (key: Key, values?: Record<string, string | number>) => string;
export declare function useTranslation(): (message: string, values?: Record<string, unknown>) => string;
export declare function useLocation(): string;
export declare function useUnsavedChanges(isDirty: boolean, retainsDraft?: (destination: URL) => boolean): void;
export declare function useModuleEvent(topic: string, listener: (event: ModuleEvent) => void): void;
export declare function useModuleQuery<TQueryFnData = unknown, TData = TQueryFnData>(
  tool: string,
  args?: Args,
  options?: {
    enabled?: boolean;
    placeholderData?: TQueryFnData | ((previousData: TQueryFnData | undefined) => TQueryFnData | undefined);
    select?: (data: TQueryFnData) => TData;
    refetchInterval?: number | false;
    refetchOnWindowFocus?: boolean | "always";
    refetchOnReconnect?: boolean | "always";
    refetchOnMount?: boolean | "always";
    retry?: boolean | number | ((failureCount: number, error: Error) => boolean);
    staleTime?: number;
    gcTime?: number;
  },
): QueryResult<TData>;
export declare function useModuleMutation<T = unknown>(tool: string, options?: MutationOptions<T>): MutationResult<T>;
export declare function useIdempotentMutation<T = unknown>(
  tool: string,
  options?: MutationOptions<T> & { requestKeyField?: string; isSettled?: (value: T, args: Args) => boolean },
): MutationResult<T> & {
  pendingReceipts: PendingReceipt[];
  forget: (requestKey: string) => void;
  reconcile: (receipt: PendingReceipt) => void;
};
export declare function ReceiptStatus(props: { check: () => void; pending?: boolean }): ReactNode;
export declare function useConfirmation(): (options: {
  title: string;
  message?: string;
  danger?: boolean;
  action?: string;
  cancel?: string;
}) => Promise<boolean>;

// Controls & Forms
export declare function Button(
  props: Omit<ComponentProps<"button">, "className"> & {
    className?: string;
    variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "link" | "default" | "destructive";
    size?: "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";
    loading?: boolean;
    nativeButton?: boolean;
    render?: ReactNode;
  },
): ReactNode;
export declare function Input(props: ComponentProps<"input"> & { label?: string }): ReactNode;
export declare function Textarea(props: ComponentProps<"textarea"> & { label?: string }): ReactNode;
export declare function Select(props: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  icon?: ReactNode;
  hideLabel?: boolean;
}): ReactNode;
export declare function FileTypeIcon(props: { name: string; directory?: boolean }): ReactNode;
export declare function CheckControl(props: { children?: ReactNode; className?: string } & Pick<ComponentProps<typeof Checkbox.Root>, 'name' | 'checked' | 'defaultChecked' | 'disabled' | 'onCheckedChange' | 'id' | 'aria-label' | 'aria-describedby'>): ReactNode;
export declare function Progress(props: { value: number; max: number; 'aria-label': string }): ReactNode;
export declare function ContextMeter(props: { value: number; max: number; 'aria-label': string }): ReactNode;
export declare function Disclosure(props: {
  defaultOpen?: boolean;
  title: ReactNode;
  children: ReactNode;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}): ReactNode;

// Layout & Slot Components
export declare function PageShell(props: {
  width?: "wide" | "standard" | "narrow" | "full";
  lang?: string;
  children: ReactNode;
}): ReactNode;
export declare function PageHeader(props: {
  title: string;
  level?: 1 | 2;
  badge?: ReactNode;
  description?: string;
  actions?: ReactNode;
  tabs?: ReactNode;
  filters?: ReactNode;
  sticky?: boolean;
}): ReactNode;
export declare function FilterBar(props: {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  onReset?: () => void;
  resetLabel?: string;
  meta?: ReactNode;
  children?: ReactNode;
}): ReactNode;
export declare function PageGrid(props: {
  primary?: "start" | "end";
  columns?: "split" | "equal";
  children: ReactNode;
}): ReactNode;
export declare function SectionCard(props: {
  title: string;
  subtitle?: ReactNode;
  description?: ReactNode;
  count?: ReactNode;
  tone?: "default" | "warning" | "danger";
  flush?: boolean;
  action?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}): ReactNode;
export declare const SectionPanel: typeof SectionCard;
export declare function StatusBanner(props: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
  icon?: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}): ReactNode;

export type RowActionItem = {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
};
export declare function RowActionMenu(props: { items: RowActionItem[]; label?: string }): ReactNode;
export declare function ItemRow(props: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  href?: string;
  onClick?: () => void;
  expanded?: boolean;
  primaryAction?: ReactNode;
  menuItems?: RowActionItem[];
  menuLabel?: string;
  children?: ReactNode;
}): ReactNode;
export declare function BoundedList<T>(props: {
  items: T[];
  limit?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, state: { expanded: boolean; toggle: () => void }) => ReactNode;
  renderDrawerItem?: (item: T) => ReactNode;
  emptyTitle?: string;
  drawerTitle?: string;
}): ReactNode;
export declare function SettingRow(props: {
  label: ReactNode;
  htmlFor?: string;
  description?: ReactNode;
  children: ReactNode;
}): ReactNode;
export declare function StickyFormBar(props: {
  dirty: boolean;
  saving?: boolean;
  error?: string;
  message?: string;
  onDiscard?: () => void;
  saveLabel?: string;
  discardLabel?: string;
}): ReactNode;
/** Render the current module's settings, or only the selected keys. Web handles validation, saving and settings.saved. Derived values are read-only. */
export declare function ModuleSettings(props: { fields?: readonly string[] }): ReactNode;
export declare function SettingsForm(props: {
  dirty: boolean;
  saving?: boolean;
  error?: string;
  message?: string;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onDiscard?: () => void;
  saveLabel?: string;
  discardLabel?: string;
  children: ReactNode;
}): ReactNode;

// Cards, Data & Feedback
export declare function Card(props: { title?: string; description?: string; children?: ReactNode }): ReactNode;
export declare function Stack(props: { children?: ReactNode; row?: boolean; className?: string }): ReactNode;
export declare function List(props: { children?: ReactNode; empty?: string }): ReactNode;
export declare function Tabs(props: {
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
}): ReactNode;
export declare function Table(props: { columns: string[]; rows: ReactNode[][]; caption?: string }): ReactNode;
export declare const DataTable: typeof Table;
export declare function SplitPane(props: { sidebar: ReactNode; children: ReactNode }): ReactNode;
export declare function Markdown(props: {
  content: string; onLinkClick?: (href: string, event: React.MouseEvent<HTMLAnchorElement>) => boolean | void;
  renderCode?: (language: string, source: string, fallback: ReactNode) => ReactNode;
  renderImage?: (path: string, alt: string) => ReactNode;
  renderTable?: (input: MarkdownTableInput, fallback: ReactNode) => ReactNode;
}): ReactNode;
export declare function Badge(props: {
  children: ReactNode;
  variant?: "neutral" | "accent" | "warning" | "info" | "success" | "danger";
}): ReactNode;
export declare function Skeleton(): ReactNode;
export declare function Alert(props: { children: ReactNode }): ReactNode;
export declare function EmptyState(props: { title: string; children?: ReactNode }): ReactNode;
export declare function InputGroup(props: ComponentProps<'div'>): ReactNode;
export declare function InputGroupAddon(props: ComponentProps<'div'> & { align?: 'inline-start' | 'inline-end' | 'block-start' | 'block-end' }): ReactNode;
export declare const InputGroupInput: typeof Input;
export declare const InputGroupTextarea: typeof Textarea;
export declare const InputGroupButton: typeof Button;
export declare function InputGroupText(props: ComponentProps<'span'>): ReactNode;
export declare function SettingsSection(props: { title: string; description?: string; children: ReactNode }): ReactNode;
export declare function DecisionCard(props: {
  source?: ReactNode;
  meta?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  preview?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}): ReactNode;
export declare function StatCard(props: { label: string; value: ReactNode; children?: ReactNode }): ReactNode;
export declare function MessageGroup(props: ComponentProps<'div'>): ReactNode;
export declare function MessageAvatar(props: ComponentProps<'div'>): ReactNode;
export declare function MessageHeader(props: ComponentProps<'div'>): ReactNode;
export declare function MessageContent(props: ComponentProps<'div'>): ReactNode;
export declare function MessageFooter(props: ComponentProps<'div'>): ReactNode;
export declare function BubbleGroup(props: ComponentProps<'div'>): ReactNode;
export declare function BubbleContent(props: ComponentProps<'div'>): ReactNode;
export declare function BubbleReactions(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentGroup(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentMedia(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentContent(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentTitle(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentDescription(props: ComponentProps<'div'>): ReactNode;
export declare function AttachmentActions(props: ComponentProps<'div'>): ReactNode;
export declare function CodeBlockHeader(props: ComponentProps<'div'>): ReactNode;
export declare function CodeBlockTitle(props: ComponentProps<'div'>): ReactNode;
export declare function CodeBlockActions(props: ComponentProps<'div'>): ReactNode;
export declare function CodeBlockFooter(props: ComponentProps<'div'>): ReactNode;
export declare function Bubble(props: ComponentProps<'div'> & { variant?: 'secondary' | 'outline' | 'default' }): ReactNode;
export declare function Attachment(props: ComponentProps<'div'> & { orientation?: 'horizontal' | 'vertical'; state?: string }): ReactNode;
export declare const AttachmentTrigger: typeof Button;
export declare const AttachmentAction: typeof Button;
export declare function CodeBlockContent(props: ComponentProps<'pre'>): ReactNode;
export declare function CodeBlockLine(props: ComponentProps<'span'>): ReactNode;
export declare function CodeBlockCopyButton(props: { code: string }): ReactNode;
export declare function Trace(props: ComponentProps<'div'>): ReactNode;
export declare function TraceLine(props: ComponentProps<'span'> & { status?: 'running' | 'pending' | 'error' }): ReactNode;
export declare function TraceIcon(props: ComponentProps<'span'>): ReactNode;
export declare function TraceTitle(props: ComponentProps<'span'>): ReactNode;
export declare function TraceDescription(props: ComponentProps<'span'>): ReactNode;
export declare const TraceCollapsible: typeof Collapsible.Root;
export declare const TraceCollapsibleTrigger: typeof Collapsible.Trigger;
export declare const TraceCollapsibleContent: typeof Collapsible.Panel;
export declare function CodeBlock(props: { code: string; lineNumbers?: boolean }): ReactNode;
export declare function Time(props: { value: unknown }): ReactNode;
export declare function CollapsedText(props: { content: string; limit?: number }): ReactNode;

// Overlays
export type OverlayProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
  closeLabel?: string;
  container?: HTMLElement | null;
};
export declare function Dialog(props: OverlayProps & { sheet?: boolean; headerAction?: ReactNode }): ReactNode;
export declare function Sheet(props: OverlayProps): ReactNode;
export declare const Drawer: typeof Sheet;
export declare function AlertDialog(
  props: OverlayProps & { message?: string; initialFocus?: RefObject<HTMLButtonElement | null> },
): ReactNode;

// Workspace & Conversation
export type WorkspaceProps = {
  sidebarLabel?: string;
  mainLabel?: string;
  sidebarOpen?: boolean;
  onSidebarOpenChange?: (open: boolean) => void;
  mobileSidebarOpen?: boolean;
  onMobileSidebarOpenChange?: (open: boolean) => void;
  toolbar?: "hidden" | "desktop";
  breadcrumb?: string;
  title?: string;
  description?: string;
};
export declare function Workspace(props: WorkspaceProps & { sidebar?: ReactNode; children?: ReactNode }): ReactNode;
export declare const SplitWorkspace: typeof Workspace;
export type WorkspaceHeaderProps = {
  title: string;
  subtitle?: string;
  status?: string;
  statusTone?: "neutral" | "success" | "warning" | "danger";
};
export declare function WorkspaceHeader(props: WorkspaceHeaderProps & { children?: ReactNode }): ReactNode;
export type ViewTabsProps = { items: { value: string; label: string }[]; value?: string; onChange?: (value: string) => void };
export declare function ViewTabs(props: ViewTabsProps & { children?: ReactNode }): ReactNode;
export type ComposerProps = { attachments?: ReactNode; hint?: string; footnote?: string; disabled?: boolean; onSubmit: () => void; actions?: ReactNode };
export declare function Composer(props: ComposerProps & { children?: ReactNode }): ReactNode;
export type PanelProps = { tone?: "default" | "question" | "muted" };
export declare function Panel(props: PanelProps & { children?: ReactNode }): ReactNode;
export declare function useSelectionMotion(root: RefObject<HTMLElement | null>, selector: string, key: string, horizontal?: boolean): void;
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
export declare function ScrollList(props: { label: string; viewportClassName?: string; children?: ReactNode }): ReactNode;
export declare function ScrollArea(props: ScrollAreaProps & { children?: ReactNode }): ReactNode;
export type MessageProps = { author: string; time?: string; tone?: "default" | "user" | "notice"; actions?: ReactNode };
export declare function Message(props: MessageProps & { children?: ReactNode }): ReactNode;
export type CodeDiffProps = { filename?: string; diff: string };
export declare function CodeDiff(props: CodeDiffProps & { children?: ReactNode }): ReactNode;
export type ActionOptionProps = { label: string; description?: string; selected?: boolean; disabled?: boolean; compact?: boolean };
export declare function ActionOption(props: ActionOptionProps & { onClick?: () => void; children?: ReactNode }): ReactNode;

export declare function UserBubble(props: { author: string; time?: string; actions?: ReactNode; children: ReactNode }): ReactNode;
export declare function TraceList(props: { children: ReactNode; title: string }): ReactNode;
export declare function AttachmentChip(props: { href: string; label: string }): ReactNode;
export declare const ConversationKit: {
  MessageScroller: typeof ScrollArea;
  MessageItem: typeof Message;
  UserBubble: typeof UserBubble;
  TraceList: typeof TraceList;
  QuestionnaireCard: typeof DecisionCard;
  AttachmentChip: typeof AttachmentChip;
  ComposerBox: typeof Composer;
};

// Compound headless primitives re-exported from @chrona/web-ui
type CompoundPart<E extends keyof React.JSX.IntrinsicElements = "div", Extra = Record<string, unknown>> = ComponentType<
  Omit<ComponentProps<E>, keyof Extra> & Extra & { render?: ReactNode; children?: ReactNode }
>;

export declare const FieldGroup: {
  Root: CompoundPart<"fieldset", { disabled?: boolean }>;
  Legend: CompoundPart<"legend">;
};
export declare const Field: CompoundPart<"div", { name?: string; invalid?: boolean; disabled?: boolean }>;
export declare const FieldLabel: CompoundPart<"label">;
export declare const FieldDescription: CompoundPart<"p">;
export declare const FieldError: CompoundPart<"div", { match?: boolean | string }>;

export declare const Collapsible: {
  Root: CompoundPart<"div", { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; disabled?: boolean }>;
  Trigger: CompoundPart<"button">;
  Panel: CompoundPart<"div", { keepMounted?: boolean }>;
};

export declare const Checkbox: {
  Root: CompoundPart<"button", { checked?: boolean; defaultChecked?: boolean; onCheckedChange?: (checked: boolean) => void; disabled?: boolean; name?: string; value?: string; required?: boolean; indeterminate?: boolean }>;
  Indicator: CompoundPart<"span", { keepMounted?: boolean }>;
};

export declare const Switch: {
  Root: CompoundPart<"button", { checked?: boolean; defaultChecked?: boolean; onCheckedChange?: (checked: boolean) => void; disabled?: boolean; name?: string; required?: boolean }>;
  Thumb: CompoundPart<"span">;
};

export declare const DropdownMenu: {
  Root: ComponentType<{ open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children?: ReactNode }>;
  Trigger: CompoundPart<"button">;
  Portal: ComponentType<{ container?: HTMLElement | null; children?: ReactNode }>;
  Positioner: CompoundPart<"div", { side?: "top" | "bottom" | "left" | "right"; align?: "start" | "center" | "end"; sideOffset?: number }>;
  Popup: CompoundPart<"div">;
  Item: CompoundPart<"div", { disabled?: boolean; closeOnClick?: boolean; onClick?: () => void }>;
  RadioGroup: CompoundPart<"div", { value: string; onValueChange(value: string): void }>;
  RadioItem: CompoundPart<"div", { value: string; disabled?: boolean }>;
  RadioItemIndicator: CompoundPart<"span">;
  LinkItem: CompoundPart<"a", { href: string }>;
  Separator: CompoundPart<"div">;
};

export declare const Popover: {
  Root: ComponentType<{ open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children?: ReactNode }>;
  Trigger: CompoundPart<"button">;
  Portal: ComponentType<{ container?: HTMLElement | null; children?: ReactNode }>;
  Positioner: CompoundPart<"div", { side?: "top" | "bottom" | "left" | "right"; align?: "start" | "center" | "end"; sideOffset?: number }>;
  Popup: CompoundPart<"div">;
  Close: CompoundPart<"button">;
};

export declare const Tooltip: {
  Provider: ComponentType<{ delay?: number; closeDelay?: number; children?: ReactNode }>;
  Root: ComponentType<{ open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; children?: ReactNode }>;
  Trigger: CompoundPart<"button">;
  Portal: ComponentType<{ container?: HTMLElement | null; children?: ReactNode }>;
  Positioner: CompoundPart<"div", { side?: "top" | "bottom" | "left" | "right"; align?: "start" | "center" | "end"; sideOffset?: number }>;
  Popup: CompoundPart<"div">;
};

export declare const Combobox: {
  Root: <Value = unknown>(props: {
    items?: readonly unknown[];
    value?: Value | null;
    defaultValue?: Value | null;
    onValueChange?: (value: Value | null) => void;
    inputValue?: string;
    onInputValueChange?: (value: string) => void;
    itemToStringLabel?: (item: Value) => string;
    itemToStringValue?: (item: Value) => string;
    isItemEqualToValue?: (item: Value, selected: Value) => boolean;
    filter?: ((itemValue: Value, query: string, itemToString?: (item: Value) => string) => boolean) | null;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    inline?: boolean;
    disabled?: boolean;
    children?: ReactNode;
  }) => ReactNode;
  Input: CompoundPart<"input">;
  Empty: CompoundPart<"div">;
  List: <Item = unknown>(props: Omit<ComponentProps<"div">, "children"> & { children?: ReactNode | ((item: Item, index: number) => ReactNode) }) => ReactNode;
  Group: CompoundPart<"div", { items?: readonly unknown[] }>;
  GroupLabel: CompoundPart<"div">;
  Collection: <Item = unknown>(props: { children: (item: Item, index: number) => ReactNode }) => ReactNode;
  Item: CompoundPart<"div", { value: unknown; disabled?: boolean }>;
  ItemIndicator: CompoundPart<"span">;
};

export declare const Questionnaire: {
  Root: CompoundPart<"form", { items?: { name: string; required?: boolean; choices?: { value: string }[] }[] }>;
  Item: CompoundPart<"fieldset", { name: string; required?: boolean; multiple?: boolean }>;
  Title: CompoundPart<"legend">;
  Description: CompoundPart<"p">;
  Choices: CompoundPart<"div">;
  Choice: CompoundPart<"label", { value: string; disabled?: boolean; checked?: boolean }>;
  ChoiceInput: CompoundPart<"input">;
  ChoiceLabel: CompoundPart<"span">;
  ChoiceShortcut: CompoundPart<"span">;
  Input: CompoundPart<"input">;
  Progress: CompoundPart<"div">;
  Error: CompoundPart<"p">;
  Previous: CompoundPart<"button">;
  Skip: CompoundPart<"button">;
  Next: CompoundPart<"button">;
  Submit: CompoundPart<"button">;
};
export declare const RadioGroup: CompoundPart<"div", { value?: unknown; defaultValue?: unknown; onValueChange?: (value: unknown) => void; disabled?: boolean; name?: string }>;
export declare const Radio: {
  Root: CompoundPart<"button", { value: unknown; disabled?: boolean }>;
  Indicator: CompoundPart<"span">;
};
export declare const ToggleGroup: CompoundPart<"div", { value?: readonly string[]; defaultValue?: readonly string[]; onValueChange?: (value: string[]) => void; disabled?: boolean }>;
export declare const Toggle: CompoundPart<"button", { value?: string; pressed?: boolean; defaultPressed?: boolean; onPressedChange?: (pressed: boolean) => void; disabled?: boolean }>;
export declare const Separator: CompoundPart<"div", { orientation?: "horizontal" | "vertical" }>;
export declare function ToastProvider(props: { children: ReactNode }): ReactNode;
export declare function useToast(): {
  toasts: { id: string; title?: ReactNode; description?: ReactNode }[];
  add: (options: { title?: ReactNode; description?: ReactNode; timeout?: number }) => string;
  close: (id: string) => void;
};

export type PickerGroup<T> = {
  id: string;
  label?: ReactNode;
  badge?: ReactNode;
  notice?: ReactNode;
  items: readonly T[];
};

export type FilterablePickerProps<T> = {
  groups: readonly PickerGroup<T>[];
  value?: T | null;
  onSelect: (item: T) => void;
  getKey: (item: T) => string;
  getSearchText?: (item: T) => string;
  isItemDisabled?: (item: T) => boolean;
  isItemEqual?: (a: T, b: T) => boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder: string;
  searchLabel?: string;
  autoFocusSearch?: boolean;
  emptyText: ReactNode;
  loading?: boolean;
  loadingText?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  renderItem: (item: T, state: { selected: boolean }) => {
    icon?: ReactNode;
    title: ReactNode;
    subtitle?: ReactNode;
    badges?: ReactNode;
    trailing?: ReactNode;
  };
  className?: string;
};

export declare function FilterablePicker<T>(props: FilterablePickerProps<T>): import("react").JSX.Element;
