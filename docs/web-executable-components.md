# Web 可执行页面

应用通过自身 `activated` handler 的 `web.page-set` 登记普通 React / TSX 编译的页面。Web 绑定真实调用者身份、活动批准版本、页面 revision 与可供用户调用的工具合同；浏览器共享 Web 的 React runtime 和主题。

`component-set` / `component-remove` 与 JSON 页面 DSL 已移除。页面直接携带 `javascript`、可选 `css` / `props` 及 `tools`；默认导出 `mount(element,host)` 并返回清理函数或 `{destroy}`。React 与共享组件从 `/pages.js` 导入，构建时作为 external 保留。完整例子、宿主 API、构建及验证入口见 [应用页面开发指南](../UI-DEVELOPMENT.md)。

`page-set` 接受 `id/title/layout?/javascript/css?/props?/tools?/content?`。`layout` 为 `document` 或 `workspace`。模块管理设置由 owner `settings` 工具声明。应用只能登记自己的页面与用户可见工具，不能通过 props 自授身份或权限。`host.call`、内容路由与源码路由核对页面 revision；工具调用继续走内核实际准入和审批。

可信应用代码在 Web 同页运行，无 iframe 或浏览器沙箱。Manifest 和路由合同不隔离同一 OS 用户的恶意代码。停用/移除后旧回调失效；同版本重新启用或回滚选择该版本登记。已经执行的浏览器代码不被远程强制终止；页面切换时调用 cleanup，释放媒体、监听器、定时器和对象 URL。

## Chat 扩展槽位

扩展通过 `web.page-set` 登记，保留页面的 `id`、`title`、`javascript` 和原有可选字段，再设置下表中的 `surface` 与 `match`。Web 按应用的活动批准版本筛选登记。组件通过 `useModuleHost()` 读取输入，经声明的 `tools` 调用所属应用。

| `surface` | `match` | 组件输入 |
| --- | --- | --- |
| `modal` | `{ slot: "chat.file-preview" }` | `host.props` 中的 `path`、`name?`、`providerId?`、`baseDir?`、`startLine?`、`endLine?` |
| `inline` | `{ slot: "chat.markdown-code", language: "mermaid" }` | `host.props.input` 中的 `slot`、`language`、`source` |
| `inline` | `{ slot: "chat.tool-result", tool: "m_example_read" }` | `slot`、`tool`、`callId?`、`text`、`error`，工具名匹配执行记录中的完整值 |
| `inline` | `{ slot: "chat.markdown-table" }` | `MarkdownTableInput` 的 `slot`、`headers`、`rows` 和 `alignments`，单元格为纯文本，未指定的对齐方式为 `null` |
| `inline` | `{ slot: "chat.composer-footer" }` | `slot`、`conversationId?` |
| `inline` | `{ slot: "chat.turn-footer" }` | `slot`、`conversationId?`、`runId` |
| `inline` | `{ slot: "chat.model-output-footer" }` | `slot`、`conversationId?`、`runId`、`outputId`、`text`，`text` 是该次输出的正文 |
| `inline` | `{ slot: "chat.floating-actions" }` | `slot`、`conversationId?` |

Chat 通过 `useModuleModal().openModalSlot?.({ slot: "chat.file-preview", props, title, size: "xl" })` 打开预览。`file-viewer` 使用相同的普通弹窗登记并加上文件预览匹配条件。预览与其 HTTP 路由都要求唯一的活动匹配项。弹窗组件缺失、冲突或加载失败时，弹窗提供复制路径操作。通用 `openModal({ module, id, ... })` 继续按显式目标打开弹窗。

代码、工具结果和表格通过 `<InlineRenderer input={input} fallback={fallback} />` 渲染唯一匹配项。表格通过 `Markdown` 的 `renderTable(input, fallback)` 回调传入 `InlineRenderer`，每张表独立调用。没有唯一匹配项或制品加载失败时，继续渲染原内容，表格保留 `<table>`、`<thead>`、`<tbody>` 和 `<th>`。

四个附加位置通过 `<InlineRenderer input={input} />` 挂载所有匹配项。Web 按应用名、页面 ID 排序，单个制品加载失败时其余制品继续渲染。Chat 决定这些位置的布局、显示时机和模型输出边界。

登记校验位于 `pages.ts`，浏览器加载器位于 `src/module-loader.tsx`，UI 宿主位于 `src/application-pages.tsx`。`registration-test.ts` 支持离线运行真实的 `activated` 处理器及登记校验。
