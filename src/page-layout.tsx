import { Search, X } from "lucide-react";
import { useId, type ReactNode, type Ref } from "react";
import { Button, ControlInput } from "./controls";
import { useTranslation } from "./locale";

export function PageShell({ width = "standard", lang, children }: {
  width?: "wide" | "standard" | "narrow" | "full"; lang?: string; children: ReactNode;
}) {
  return <div className="chrona-page-shell" data-width={width} lang={lang}>{children}</div>;
}

export function PageHeader({ title, level = 2, badge, description, actions, tabs, filters, sticky = true }: {
  title: string; level?: 1 | 2; badge?: ReactNode; description?: string; actions?: ReactNode; tabs?: ReactNode; filters?: ReactNode; sticky?: boolean;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return <header className="chrona-page-header" data-sticky={sticky ? "true" : undefined}>
    <div className="chrona-page-header-row">
      <div>
        <div className="chrona-page-title-group">
          <Heading>{title}</Heading>
          {badge}
        </div>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="chrona-page-actions">{actions}</div>}
    </div>
    {tabs}
    {filters}
  </header>;
}

export function FilterBar({ searchValue, onSearchChange, searchPlaceholder, searchLabel, onReset, resetLabel, meta, children }: {
  searchValue?: string; onSearchChange?: (value: string) => void; searchPlaceholder?: string; searchLabel?: string;
  onReset?: () => void; resetLabel?: string; meta?: ReactNode; children?: ReactNode;
}) {
  const t = useTranslation();
  return <div className="chrona-filter-bar" role="group" aria-label={searchLabel ?? t("筛选")}>
    {onSearchChange && <label className="chrona-filter-search">
      <span className="sr-only">{searchLabel ?? t("搜索")}</span>
      <span className="chrona-filter-icon" aria-hidden="true"><Search size={15} /></span>
      <ControlInput type="search" value={searchValue ?? ""} placeholder={searchPlaceholder ?? t("搜索…")} onChange={event => onSearchChange(event.target.value)} />
    </label>}
    {children}
    {onReset && <Button type="button" size="sm" variant="ghost" onClick={onReset}><X size={14} aria-hidden="true" />{resetLabel ?? t("清空筛选")}</Button>}
    {meta && <span className="chrona-filter-meta" role="status">{meta}</span>}
  </div>;
}

export function PageGrid({ primary = "start", columns, children }: { primary?: "start" | "end"; columns?: "split" | "equal"; children: ReactNode }) {
  return <div className="chrona-page-grid" data-primary={primary} data-columns={columns}>{children}</div>;
}

export function SectionCard({ title, subtitle, description, count, tone = "default", flush = false, action, headingRef, children }: {
  title: string; subtitle?: ReactNode; description?: ReactNode; count?: ReactNode; tone?: "default" | "warning" | "danger"; flush?: boolean;
  action?: ReactNode; headingRef?: Ref<HTMLHeadingElement>; children: ReactNode;
}) {
  const heading = useId();
  return <section className="chrona-page-section" data-tone={tone === "default" ? undefined : tone} data-flush={flush ? "true" : undefined} aria-labelledby={heading}>
    <header className="chrona-page-section-header">
      <div className="chrona-page-section-title">
        <h3 id={heading} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h3>
        {count !== undefined && count !== null && <span className="ui-badge" data-tone={tone === "warning" ? "warning" : tone === "danger" ? "danger" : "neutral"}>{count}</span>}
        {subtitle && <span className="chrona-page-section-subtitle">{subtitle}</span>}
      </div>
      {action && <div className="chrona-page-actions">{action}</div>}
    </header>
    {description && <p className="chrona-page-section-desc">{description}</p>}
    <div className="chrona-page-section-body">{children}</div>
  </section>;
}
export const SectionPanel = SectionCard;

export function StatusBanner({ tone = "neutral", icon, title, action, children }: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info"; icon?: ReactNode; title: ReactNode; action?: ReactNode; children?: ReactNode;
}) {
  return <div className="ui-status-banner" data-tone={tone} role={tone === "danger" ? "alert" : "status"}>
    <div className="ui-status-banner-main">
      {icon}
      <span>{title}</span>
      {children}
    </div>
    {action && <div className="chrona-page-actions">{action}</div>}
  </div>;
}
