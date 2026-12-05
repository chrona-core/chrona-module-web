import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "./ui";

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
