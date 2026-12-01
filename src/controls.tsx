import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { Button as HeadlessButton } from "@base-ui/react/button";
import { Input as HeadlessInput } from "@base-ui/react/input";
import type { ComponentProps, ReactNode } from "react";

export function Button({ variant, size = "md", loading = false, className = "", disabled, ...props }: Omit<ComponentProps<typeof HeadlessButton>, "className"> & { className?: string;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "link" | "default" | "destructive";
  size?: "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";
  loading?: boolean;
}) {
  const classes = className.split(" ");
  const tone = variant === "default" || !variant && classes.includes("primary") ? "primary"
    : variant === "destructive" || !variant && classes.includes("danger") ? "danger" : variant ?? "outline";
  return <HeadlessButton {...props} className={`ui-button ${className}`} data-variant={tone} data-size={size} disabled={disabled || loading} aria-busy={loading || undefined}>
    {loading && <span className="ui-spinner" aria-hidden="true" />}{props.children}
  </HeadlessButton>;
}

export function ControlInput({ className = "", ...props }: ComponentProps<typeof HeadlessInput>) {
  return <HeadlessInput {...props} className={`ui-control ${className}`} />;
}
export function Textarea({ label, className = "", ...props }: ComponentProps<"textarea"> & { label?: string }) {
  const control = <textarea {...props} className={`ui-control ${className}`} />;
  return label ? <label className="ui-field">{label}{control}</label> : control;
}
export { Tabs } from "@base-ui/react/tabs";

export function Disclosure({ title, children, className = "", ...props }: {
  title: ReactNode; children: ReactNode; className?: string; open?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  return <Collapsible.Root className={className} {...props}>
    <Collapsible.Trigger className="ui-disclosure"><ChevronRight size={15} aria-hidden="true" />{title}</Collapsible.Trigger>
    <Collapsible.Panel>{children}</Collapsible.Panel>
  </Collapsible.Root>;
}
