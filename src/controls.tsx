/*! @react-symbols/icons
MIT License

Copyright (c) 2022 Pablo Hernández

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { Audio, BracketsPurple, BracketsYellow, Bun, CodeOrange, Database, Docker, Document, Gear, Git, Go, Image, Java, Js, Markdown as MarkdownIcon, Nix, Node, PDF, Python, Reactjs, Reactts, Readme, Robot, Rust, Shell, SVG, Tsconfig, TypeScript, Video, Yaml, Zip } from '@react-symbols/icons/files';
import { FolderComponents, FolderConfig, FolderDocuments, FolderNodeModules, FolderPurple, FolderPurpleCode, FolderRed, FolderRedCode, FolderSrc } from '@react-symbols/icons/folders';
import { Checkbox } from "@base-ui/react/checkbox";
import { Meter } from "@base-ui/react/meter";
import { Progress as BaseProgress } from "@base-ui/react/progress";
import { Collapsible } from "@base-ui/react/collapsible";
import { Check, ChevronRight } from "lucide-react";
import { Button as HeadlessButton } from "@base-ui/react/button";
import { Input as HeadlessInput } from "@base-ui/react/input";
import { useId, type ComponentProps, type ReactNode } from "react";

// Explicit imports keep the unused symbol catalogue out of the offline bundle.
const special = new Map(Object.entries({ 'agents.md': Robot, 'readme.md': Readme, 'package.json': Node, 'tsconfig.json': Tsconfig, 'bun.lock': Bun, 'bun.lockb': Bun, '.gitignore': Git, '.env': Gear, dockerfile: Docker }));
const types = new Map(Object.entries({ ts: TypeScript, mts: TypeScript, tsx: Reactts, js: Js, mjs: Js, cjs: Js, jsx: Reactjs, css: BracketsPurple, html: CodeOrange, json: BracketsYellow, jsonc: BracketsYellow, md: MarkdownIcon, mdx: MarkdownIcon, markdown: MarkdownIcon, nix: Nix, pdf: PDF, svg: SVG, png: Image, jpg: Image, jpeg: Image, gif: Image, webp: Image, zip: Zip, gz: Zip, tar: Zip, py: Python, rs: Rust, go: Go, java: Java, sh: Shell, bash: Shell, sql: Database, yaml: Yaml, yml: Yaml, mp3: Audio, wav: Audio, mp4: Video, webm: Video }));
const folders = new Map(Object.entries({ src: FolderSrc, docs: FolderDocuments, components: FolderComponents, config: FolderConfig, node_modules: FolderNodeModules, test: FolderRedCode, tests: FolderRedCode, '.git': FolderRed }));
// Reveal the active tab on selection or resize without moving ancestor scroll areas.
export function revealActiveTab(list: HTMLElement | null) {
  if (!list || typeof ResizeObserver === 'undefined') return;
  const reveal = () => {
    if (list.scrollWidth <= list.clientWidth) return;
    const options = { block: 'nearest', inline: 'nearest', container: 'nearest' } as const;
    list.querySelector('[aria-selected=true], [aria-current=page]')?.scrollIntoView(options);
  };
  const observer = new ResizeObserver(reveal);
  observer.observe(list);
  return () => observer.disconnect();
}

export function FileTypeIcon({ name, directory = false }: { name: string; directory?: boolean }) {
  const base = name.split(/[/\\]/).pop()!.toLowerCase();
  const Icon = directory ? (base.startsWith('chrona-module-') ? FolderPurpleCode : folders.get(base) ?? FolderPurple)
    : special.get(base) ?? types.get(base.slice(base.lastIndexOf('.') + 1)) ?? Document;
  return <span className="ui-file-type" aria-hidden="true"><Icon /></span>;
}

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
  defaultOpen?: boolean; title: ReactNode; children: ReactNode; className?: string; open?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  return <Collapsible.Root data-slot="collapsible" className={className} {...props}>
    <Collapsible.Trigger className="ui-disclosure"><ChevronRight size={15} aria-hidden="true" />{title}</Collapsible.Trigger>
    <Collapsible.Panel keepMounted>{children}</Collapsible.Panel>
  </Collapsible.Root>;
}

export function CheckControl({ children, className, ...props }: { children?: ReactNode; className?: string } & Pick<ComponentProps<typeof Checkbox.Root>, 'name' | 'checked' | 'defaultChecked' | 'disabled' | 'onCheckedChange' | 'id' | 'aria-label' | 'aria-describedby'>) {
  const generated = useId();
  const id = props.id ?? generated;
  const control = <Checkbox.Root {...props} id={id} nativeButton render={<HeadlessButton type="button" />} className="ui-check"><Checkbox.Indicator><Check size={14} aria-hidden /></Checkbox.Indicator></Checkbox.Root>;
  return children ? <span className={className}>{control}<label htmlFor={id}>{children}</label></span> : control;
}
export function Progress({ value, max, ...props }: { value: number; max: number; 'aria-label': string }) {
  return <BaseProgress.Root {...props} max={max || 1} value={max > 0 ? Math.min(max, value) : null}>
    <BaseProgress.Track className="ui-progress"><BaseProgress.Indicator /></BaseProgress.Track>
  </BaseProgress.Root>;
}
export function ContextMeter({ value, max, ...props }: { value: number; max: number; 'aria-label': string }) {
  if (!(max > 0)) return null;
  const percent = Math.round(100 * value / max);
  return <Meter.Root {...props} className="ui-meter" value={Math.min(max, value)} max={max} aria-valuetext={percent + '%'}>
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="9" pathLength="100" strokeDasharray={Math.min(100, percent) + ' 100'} /></svg>{percent}%
  </Meter.Root>;
}

export function InputGroup({ className = 'ui-input-group', ...props }: ComponentProps<'div'>) {
  return <div role="group" data-slot="input-group" className={className} {...props} />;
}
export function InputGroupAddon({ align = 'inline-start', ...props }: ComponentProps<'div'> & { align?: 'inline-start' | 'inline-end' | 'block-start' | 'block-end' }) {
  return <div role="group" data-slot="input-group-addon" data-align={align} onMouseDown={event => {
    if ((event.target as Element).closest('button,a,input,textarea,[role=button]')) return;
    event.preventDefault();
    event.currentTarget.parentElement?.querySelector<HTMLElement>('[data-slot=input-group-control]')?.focus();
  }} {...props} />;
}
export function InputGroupButton(props: ComponentProps<typeof Button>) {
  return <Button type="button" variant="ghost" size="sm" data-slot="input-group-button" {...props} />;
}
export function InputGroupText(props: ComponentProps<'span'>) { return <span data-slot="input-group-text" {...props} />; }
export function InputGroupInput(props: ComponentProps<typeof ControlInput>) { return <ControlInput data-slot="input-group-control" {...props} />; }
export function InputGroupTextarea(props: ComponentProps<typeof Textarea>) { return <Textarea data-slot="input-group-control" {...props} />; }
