import { X } from "lucide-react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "./locale";
import { Button } from "./controls";

export type OverlayProps = { open: boolean; title: string; children: ReactNode; onClose: () => void; className?: string; closeLabel?: string; container?: HTMLElement | null };
export function Dialog({ sheet, open, title, onClose, children, className = "", closeLabel, container }: OverlayProps & { sheet?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return <BaseDialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <BaseDialog.Portal container={container}><BaseDialog.Backdrop className={`ui-backdrop ${sheet ? "ui-sheet-backdrop" : ""}`} />
      <BaseDialog.Popup className={`ui-dialog ${className}`} initialFocus={sheet ? heading : undefined}>
        {sheet || closeLabel ? <header className="ui-overlay-header">
          <BaseDialog.Title ref={heading} tabIndex={sheet ? -1 : undefined}>{title}</BaseDialog.Title>
          {closeLabel && <BaseDialog.Close render={<Button variant="ghost" size="icon" aria-label={closeLabel} />}><X size={18} aria-hidden="true" /></BaseDialog.Close>}
        </header> : <BaseDialog.Title>{title}</BaseDialog.Title>}
        {children}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  </BaseDialog.Root>;
}
export function Sheet({ className = "", ...props }: OverlayProps) {
  return <Dialog {...props} sheet className={`ui-sheet ${className}`} />;
}
export function AlertDialog({ open, title, onClose, children, className = "", message, initialFocus, container }: OverlayProps & { message?: string; initialFocus?: React.RefObject<HTMLButtonElement | null> }) {
  return <BaseAlertDialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
    <BaseAlertDialog.Portal container={container}><BaseAlertDialog.Backdrop className="ui-backdrop ui-alert-backdrop" />
      <BaseAlertDialog.Popup initialFocus={initialFocus} className={`ui-dialog ui-alert-dialog ${className}`}>
        <BaseAlertDialog.Title>{title}</BaseAlertDialog.Title>
        {message && <BaseAlertDialog.Description>{message}</BaseAlertDialog.Description>}
        {children}
      </BaseAlertDialog.Popup>
    </BaseAlertDialog.Portal>
  </BaseAlertDialog.Root>;
}

type Confirmation = { title: string; message?: string; danger?: boolean; action?: string; cancel?: string };
const Confirm = createContext<(options: Confirmation) => Promise<boolean>>(async () => false);
export const useConfirmation = () => useContext(Confirm);
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const t = useTranslation();
  const [options, setOptions] = useState<Confirmation | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const answer = useRef<((value: boolean) => void) | null>(null);
  const confirm = useRef((next: Confirmation) => new Promise<boolean>(resolve => {
    answer.current?.(false);
    answer.current = resolve;
    setOptions(next);
  })).current;
  const decide = (value: boolean) => {
    answer.current?.(value);
    answer.current = null;
    setOptions(null);
  };
  return <Confirm.Provider value={confirm}>{children}
    <AlertDialog open={!!options} title={options?.title ?? ""} onClose={() => decide(false)} message={options?.message} initialFocus={cancel}>
      <div className="row ui-dialog-actions">
        <Button ref={cancel} onClick={() => decide(false)}>{options?.cancel ?? t("取消")}</Button>
        <Button variant={options?.danger ? "danger" : "primary"} onClick={() => decide(true)}>{options?.action ?? t("确认")}</Button>
      </div>
    </AlertDialog>
  </Confirm.Provider>;
}
