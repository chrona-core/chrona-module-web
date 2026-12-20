import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "./ui";
import { resolveModalSlot, matchesInlineSlot } from '../extension-slots';

test('[FILES-104] project images resolve through the owner only',()=>{
  const paths:string[]=[];
  const html=renderToStaticMarkup(<Markdown content={'![ATLAS](docs/atlas-ui/overview.webp) ![web](https://example.org/p.png) ![net](//example.org/x)'}
    renderImage={(src,alt)=>{paths.push(src);return <strong>{alt}</strong>}}/>);
  expect(paths).toEqual(['docs/atlas-ui/overview.webp']);
  expect(html).toContain('<strong>ATLAS</strong>');
  expect(html).not.toContain('src="https:');
});
test('[FILES-103/105] handler modes and legacy preview coexistence',()=>{
  const input={slot:'files.open',name:'Data.CSV',module:'table',id:'main',mode:'preview',mime:'text/csv'} as const;
  expect(matchesInlineSlot({slot:'files.open',extensions:['.csv'],modes:['preview']},input)).toBe(true);
  expect(matchesInlineSlot({slot:'files.open',extensions:['.csv'],modes:['edit']},input)).toBe(false);
  const pages=['file-viewer','files'].map(module=>({module,id:'preview',match:{slot:'chat.file-preview' as const}}));
  expect(resolveModalSlot(pages,'chat.file-preview')?.module).toBe('files');
  expect(resolveModalSlot([...pages,{...pages[0]!,module:'third'}],'chat.file-preview')).toBeUndefined();
});
import type { MarkdownTableInput } from "../extension-slots";

test("shared Markdown preserves headings, tasks, lists, code and safe inline formatting", () => {
  const html = renderToStaticMarkup(<Markdown content={'# 标题\n- 第一项\n- [x] 已完成\n\n```ts\n<script>alert(1)</script>\n```\n**强调** `代码` [本地](/files)\n[危险](javascript:alert) [远程](//example.com)'} />);
  expect(html).toContain("<h3>标题</h3>");
  expect(html).toMatch(/<li[^>]*>第一项<\/li>/);
  expect(html).toContain('type="checkbox"');
  expect(html).toContain("checked");
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(html).toMatch(/<strong[^>]*>强调<\/strong>/);
  expect(html).toMatch(/<code[^>]*>代码<\/code>/);
  expect(html).toContain('href="/files"');
  expect(html).not.toContain('href="javascript:');
  expect(html).not.toContain('href="//');
});

test("code renderer receives the parsed language and source without changing inline code", () => {
  const html = renderToStaticMarkup(<Markdown content={'```mermaid\ngraph TD\n```\n\n`inline`'}
    renderCode={(language, source, fallback) => language === 'mermaid' ? <output>{source}</output> : fallback} />);
  expect(html).toMatch(/<output>graph TD\s*<\/output>/);
  expect(html).toMatch(/<code[^>]*>inline<\/code>/);
});

test("[WEB-052] short tables need no extra action, long tables preview eight rows", () => {
  const rows = Array.from({ length: 13 }, (_, index) => `| Row ${index + 1} |`);
  const table = (size: number) => renderToStaticMarkup(<Markdown content={["| Name |", "| --- |", ...rows.slice(0, size)].join("\n")} />);
  expect(table(12)).toContain("Row 12");
  expect(table(12)).not.toContain("<button");
  const html = table(13);
  expect(html).toMatch(/展开剩余 5 行|Show 5 more rows/);
  expect(html.match(/<tr\b/g)).toHaveLength(9);
  expect(html).toContain("Row 8");
  expect(html).not.toContain("Row 9");
  expect(html).toMatch(/<button[^>]+aria-expanded="false"/);
});

test("Markdown offers each table's cell text and alignment with the original semantic fallback", () => {
  const content = [
    "| Left | Center | Right | Plain |\n| :--- | :---: | ---: | --- |\n| **bold** | `code` | [link](/files) | escaped \\| pipe |",
    "| Other |\n| --- |\n| second |",
  ].join("\n\n");
  const inputs: MarkdownTableInput[] = [];
  const html = renderToStaticMarkup(<Markdown content={content} renderTable={(input, fallback) => {
    inputs.push(input);
    return input.headers[0] === "Other" ? <output>Replacement</output> : fallback;
  }} />);
  expect(inputs).toEqual([
    { slot: "chat.markdown-table", headers: ["Left", "Center", "Right", "Plain"],
      rows: [["bold", "code", "link", "escaped | pipe"]], alignments: ["left", "center", "right", null] },
    { slot: "chat.markdown-table", headers: ["Other"], rows: [["second"]], alignments: [null] },
  ]);
  expect(html.match(/<table\b/g)).toHaveLength(1);
  for (const tag of ["thead", "tbody", "th", "td"]) expect(html).toMatch(new RegExp(`<${tag}\\b`));
  expect(html).toContain("<strong>bold</strong>");
  expect(html).toContain('<a href="/files">link</a>');
  expect(html).toContain("<output>Replacement</output>");
});
