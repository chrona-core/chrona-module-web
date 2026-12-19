import { X } from "lucide-react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useOverlayContainer } from "./overlay-container";
import { useTranslation } from "./locale";
import { Button } from "./controls";
import type { ModuleModalRequest, ModuleModalSlotRequest } from "./module-host";

export type OverlayProps = { open: boolean; title: string; children: ReactNode; onClose: () => void; className?: string; closeLabel?: string; container?: HTMLElement | null };
export function Dialog({ sheet, open, title, onClose, children, className = "", closeLabel, container, headerAction }: OverlayProps & { sheet?: boolean; headerAction?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return <BaseDialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <BaseDialog.Portal container={useOverlayContainer(container)}><BaseDialog.Backdrop className={`ui-backdrop ${sheet ? "ui-sheet-backdrop" : ""}`} />
      <BaseDialog.Popup className={`ui-dialog ${className}`} initialFocus={sheet ? heading : undefined}>
        {sheet || closeLabel ? <header className="ui-overlay-header">
          <BaseDialog.Title ref={heading} tabIndex={sheet ? -1 : undefined}>{title}</BaseDialog.Title>
          <div className="row">{headerAction}{closeLabel && <BaseDialog.Close render={<Button variant="ghost" size="icon" aria-label={closeLabel} />}><X size={18} aria-hidden="true" /></BaseDialog.Close>}</div>
        </header> : <BaseDialog.Title>{title}</BaseDialog.Title>}
        {children}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  </BaseDialog.Root>;
}
export function Sheet({ className = "", ...props }: OverlayProps) {
  return <Dialog {...props} sheet className={`ui-sheet ${className}`} />;
}
export function AlertDialog({ open, title, onClose, children, className = "", message, initialFocus, container }: Omit<OverlayProps, "container"> & { message?: string; initialFocus?: React.RefObject<HTMLButtonElement | null>; container?: ReturnType<typeof useOverlayContainer> }) {
  return <BaseAlertDialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <BaseAlertDialog.Portal container={useOverlayContainer(container)}><BaseAlertDialog.Backdrop className="ui-backdrop ui-alert-backdrop" />
      <BaseAlertDialog.Popup initialFocus={initialFocus} className={`ui-dialog ui-alert-dialog ${className}`}>
        <BaseAlertDialog.Title>{title}</BaseAlertDialog.Title>
        {message && <BaseAlertDialog.Description>{message}</BaseAlertDialog.Description>}
        {children}
      </BaseAlertDialog.Popup>
    </BaseAlertDialog.Portal>
  </BaseAlertDialog.Root>;
}

export function ModuleModalFallback({ loading, copyText }: { loading?: boolean; copyText?: string }) {
  const t = useTranslation();
  const [copyStatus, setCopyStatus] = useState("");
  if (loading) return <p role="status">{t("加载中……")}</p>;
  return <>
    <p role="status">{t("预览模块暂未启用或不可用。")}</p>
    {copyText && <><p className="ui-module-modal-path">{copyText}</p>
      <Button onClick={() => { void navigator.clipboard.writeText(copyText).then(() => setCopyStatus(t("已复制")), () => setCopyStatus(t("复制失败"))); }}>{t("复制路径")}</Button>
      <span role="status">{copyStatus}</span></>}
  </>;
}

export function ModuleModalOverlay({ request, title, loading, onClose, children }: {
  request: ModuleModalRequest | ModuleModalSlotRequest; title?: string; loading: boolean; onClose: () => void; children?: ReactNode;
}) {
  const t = useTranslation();
  const large = request.size === "xl";
  const [expanded, setExpanded] = useState(large && 'slot' in request && request.slot === 'chat.file-preview');
  const copyText = request.fallbackCopyText ?? ("slot" in request ? request.props.path : undefined);
  return <Dialog open title={request.title ?? title ?? t("预览")} onClose={onClose} closeLabel={t("关闭")}
    headerAction={large && <Button variant="ghost" size="sm" onClick={() => setExpanded(value => !value)}>{expanded ? t("恢复窗口") : t("最大化")}</Button>}
    className={`ui-module-modal ui-module-modal-${request.size ?? "lg"}${expanded ? " ui-module-modal-expanded" : ""}`}>
    {request.description && <p>{request.description}</p>}
    {children ?? <ModuleModalFallback loading={loading} copyText={copyText} />}
  </Dialog>;
}

type Confirmation = { title: string; message?: string; danger?: boolean; action?: string; cancel?: string };
type ConfirmationRequest = Confirmation & { container?: ReturnType<typeof useOverlayContainer> };
const Confirm = createContext<(options: ConfirmationRequest) => Promise<boolean>>(async () => false);
export function useConfirmation() {
  const confirm = useContext(Confirm), container = useOverlayContainer();
  return useCallback((options: Confirmation) => confirm({ ...options, container }), [confirm, container]);
}
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const t = useTranslation();
  const [options, setOptions] = useState<ConfirmationRequest & { open: boolean }>();
  const cancel = useRef<HTMLButtonElement>(null);
  const answer = useRef<((value: boolean) => void) | null>(null);
  const confirm = useRef((next: ConfirmationRequest) => new Promise<boolean>(resolve => {
    answer.current?.(false);
    answer.current = resolve;
    setOptions({ ...next, open: true });
  })).current;
  const decide = (value: boolean) => {
    answer.current?.(value);
    answer.current = null;
    setOptions(current => current && { ...current, open: false });
  };
  return <Confirm.Provider value={confirm}>{children}
    <AlertDialog open={options?.open ?? false} title={options?.title ?? ""} onClose={() => decide(false)} message={options?.message} initialFocus={cancel} container={options?.container}>
      <div className="row ui-dialog-actions">
        <Button ref={cancel} onClick={() => decide(false)}>{options?.cancel ?? t("取消")}</Button>
        <Button variant={options?.danger ? "danger" : "primary"} onClick={() => decide(true)}>{options?.action ?? t("确认")}</Button>
      </div>
    </AlertDialog>
  </Confirm.Provider>;
}
