export const additiveInlineSlots = [
  "chat.composer-footer", "chat.turn-footer", "chat.model-output-footer", "chat.floating-actions",
] as const;

type AdditiveInlineSlot = typeof additiveInlineSlots[number];
export type FileHandler = { module: string; id: string; title: string; extensions: string[]; modes: ('preview' | 'edit')[] };
export type InlineMatch =
  | { slot: 'files.open'; extensions: string[]; modes: ('preview' | 'edit')[] }
  | { slot: "chat.markdown-code"; language: string }
  | { slot: "chat.tool-result"; tool: string }
  | { slot: "chat.markdown-table" | AdditiveInlineSlot | "workspace.sidebar" | "files.workspace" };
export type ModalMatch = { slot: "chat.file-preview" };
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
  workspaceFiles?: { title: string; content: import("react").ReactNode };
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

export type ChatFilePreviewInput = {
  path: string; name?: string; providerId?: string; baseDir?: string; startLine?: number; endLine?: number;
};

export function resolveModalSlot<Page extends { match?: PageMatch; module?: string; id?: string }>(pages: readonly Page[] | undefined, slot: ModalMatch["slot"]) {
  const matches = pages?.filter(page => page.match?.slot === slot);
  if (matches?.length === 2 && matches.every(p => p.id === 'preview') && matches.some(p => p.module === 'file-viewer')) {
    const unified = matches.find(p => p.module === 'files');
    if (unified) return unified;
  }
  return matches?.length === 1 ? matches[0] : undefined;
}

export function matchesInlineSlot(match: PageMatch | undefined, input: InlineInput) {
  if (input.slot === 'files.open') return match?.slot === input.slot && match.modes.includes(input.mode) &&
    match.extensions.includes(input.name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? '');
  if (input.slot === "chat.markdown-code") return match?.slot === input.slot && match.language === input.language;
  if (input.slot === "chat.tool-result") return match?.slot === input.slot && match.tool === input.tool;
  return match?.slot === input.slot;
}
