# Web 可执行页面

应用通过自身 `activated` handler 的 `web.page-set` 登记普通 React / TSX 编译的页面。Web 绑定真实调用者身份、活动批准版本、页面 revision 与可供用户调用的工具合同；浏览器共享 Web 的 React runtime 和主题。

页面携带 `javascript`、可选 `css`、`props` 及 `tools`，默认导出 React 组件。构建保留 React 与共享组件的 ESM 导入。Web 在登记时核对运行时导出，按内容复用页面资源。完整例子、宿主 API、构建及验证入口见 [应用页面开发指南](../UI-DEVELOPMENT.md)。

`page-set` 接受 `id/title/layout?/javascript/css?/props?/tools?/content?/transfer?`。`layout` 为 `document` 或 `workspace`。模块管理设置由 owner `settings` 工具声明。`tools` 声明应用自身可供页面调用的工具，`transfer` 声明 Web 用于申请流式传输凭据的模块回调。`host.call`、内容路由、文件传输与源码路由核对页面 revision。工具调用继续走内核准入和审批。

可信应用代码在 Web 同页运行，无 iframe 或浏览器沙箱。Manifest 和路由合同不隔离同一 OS 用户的恶意代码。停用/移除后旧回调失效；同版本重新启用或回滚选择该版本登记。已经执行的浏览器代码不被远程强制终止；页面切换时调用 cleanup，释放媒体、监听器、定时器和对象 URL。

## 应用页标签

在 `web.page-set` 中设置 `match: { slot: "apps.tab" }`，`surface` 可省略或设为 `"page"`。匹配对象只接受 `slot` 字段。`GET /api/web/pages` 与登录后的 bootstrap 页面清单包含活动版本的登记、图标、默认及双语文案和 revision。

Web 在「应用」页标题下显示「我的应用」和各应用标签，贡献按应用名、页面 ID 排序，标题和简介使用当前语言。没有有效贡献时直接显示应用目录。标签贡献从目录卡片中移除。

标签地址为 `/apps?tab=<module>/<id>`，使用字面斜杠，也识别编码后的斜杠。`/apps` 显示「我的应用」。请求的标签不可用时，Web 保留地址并显示「我的应用」。当贡献重新有效时，Web 恢复选中请求的标签。

已启用模块可用 `match: { slot: "apps.home" }` 提供「我的应用」页面。只在恰好有一个有效贡献时挂载该页面，其余情况显示内置目录。通过 `useModuleHost().props` 读取 `embedded: true` 和 `launchers`。每个启动项提供 `module`、`id`、已本地化的 `title`，以及可选的 `description` 和 `icon`。Web 继续按登记的 revision 与工具列表授权页面调用。

标签面板沿用登记页面的工具、样式和弹窗接口。Web 在原 `host.props` 中设置 `embedded: true`，并以文档布局显示「应用」宿主页。独立地址 `/p/<module>/<id>` 使用页面自身布局及原始 props。

## 工作区右栏（WEB-070）

扩展模块用独立页面 ID 登记 `surface: "inline"` 和 `match: { slot: "workspace.sidebar" }`，单独声明所需工具。`main` 主页可供用户跳转。通过 `useModuleHost().props.input` 读取 `slot` 和可选的 `conversationId`、`contextId`。缺少上下文时显示空状态或与会话无关的内容。

`layout: "workspace"` 的宿主通过可选的 `useModuleHost().renderSidebar` 判断是否显示入口。打开后在内容区旁调用该函数，传入 `drawer`、`onClose` 和当前栏已确认的目标。Web 排除宿主自身的扩展，使用所选页面自己的工具权限和错误边界。

## Chat 应用操作示例

应用在激活时通过已有的 `web.page-set` 权限登记弹窗。用 `buildChronaPage` 构建页面，例如 [草稿模板示例](../integration/draft-action.fixture.tsx)。命令名不含斜杠，长度 2 至 41，使用小写字母、数字或连字符，以字母开头。

```ts
await chrona.call({ moduleId: chrona.dependencies.web, tool: 'page-set' }, {
  ...artifact, id: 'weekly', title: '周报模板', surface: 'modal',
  match: { slot: 'chat.commands', command: 'weekly', conversationAction: true },
});
```

在组件中通过 `useModuleHost()` 访问 `host.props.conversationId`，空白草稿没有会话 ID。仅由 Chat 操作打开的弹窗可以调用 `host.offerDraftText?.(text)` 提议一段非空纯文本，长度上限 100000 个 UTF-16 代码单元。用户在 Chat 中确认后才插入，不能直接发送。菜单操作在原选区插入或替换，命令操作替换命令文字。其他会话、应用版本变更或草稿变化时只能复制。关闭弹窗不会修改草稿。

## Chat 扩展槽位

扩展通过 `web.page-set` 登记，保留页面的 `id`、`title`、`javascript` 和原有可选字段，再设置下表中的 `surface` 与 `match`。Web 按应用的活动批准版本筛选登记。组件通过 `useModuleHost()` 读取输入，经声明的 `tools` 调用所属应用。

| `surface` | `match` | 组件输入 |
| --- | --- | --- |
| `modal` | `{ slot: "chat.commands", command: "weekly", conversationAction: true }` | 输入 `/weekly` 选择，`conversationAction` 可省略，开启后也显示在会话操作菜单 |
| `modal` | `{ slot: "chat.conversation-actions" }` | 仅在会话操作菜单中展示，目标可以是侧栏中未选中的会话 |
| `modal` | `{ slot: "chat.file-preview" }` | `host.props` 中的 `path`、`name?`、`providerId?`、`baseDir?`、`run?: { id, runId }`、`startLine?`、`endLine?` |
| `inline` | `{ slot: "files.open", extensions: [".csv"], modes: ["preview", "edit"] }` | Files 按页面选择，host.props.input 提供 name、mime、mode、可用的 url 或 text。编辑模式通过 onChange(text) 更新草稿。仅可信应用，见统一文件契约 FILES-103。 |
| `inline` | `{ slot: "chat.markdown-code", language: "mermaid" }` | `host.props.input` 中的 `slot`、`language`、`source` |
| `inline` | `{ slot: "chat.tool-result", tool: "m_example_read" }` | `slot`、`tool`、`callId?`、`text`、`error`，工具名匹配执行记录中的完整值 |
| `inline` | `{ slot: "chat.markdown-table" }` | `MarkdownTableInput` 的 `slot`、`headers`、`rows` 和 `alignments`，单元格为纯文本，未指定的对齐方式为 `null` |
| `inline` | `{ slot: "chat.composer-footer" }` | `slot`、`conversationId?` |
| `inline` | `{ slot: "chat.turn-footer" }` | `slot`、`conversationId?`、`runId` |
| `inline` | `{ slot: "chat.model-output-footer" }` | `slot`、`conversationId?`、`runId`、`outputId`、`text`，`text` 是该次输出的正文 |
| `inline` | `{ slot: "chat.floating-actions" }` | `slot`、`conversationId?` |

Chat 通过 `useModuleModal().openModalSlot?.({ slot: "chat.file-preview", props, title, size: "xl" })` 打开预览。统一 Files 登记 preview 弹窗。迁移期间仅有 files/preview 与旧 file-viewer/preview 同时注册时选择前者。其他情况下预览与 HTTP 路由都要求唯一的活动匹配项。弹窗组件缺失、冲突或加载失败时，弹窗提供复制路径操作。通用 `openModal({ module, id, ... })` 继续按显式目标打开弹窗。

代码、工具结果和表格通过 `<InlineRenderer input={input} fallback={fallback} />` 渲染唯一匹配项。表格通过 `Markdown` 的 `renderTable(input, fallback)` 回调传入 `InlineRenderer`，每张表独立调用。没有唯一匹配项或制品加载失败时，继续渲染原内容，表格保留 `<table>`、`<thead>`、`<tbody>` 和 `<th>`。

四个附加位置通过 `<InlineRenderer input={input} />` 挂载所有匹配项。Web 按应用名、页面 ID 排序，单个制品加载失败时其余制品继续渲染。Chat 决定这些位置的布局、显示时机和模型输出边界。

登记校验位于 `pages.ts`，浏览器加载器位于 `src/module-loader.tsx`，UI 宿主位于 `src/application-pages.tsx`。`registration-test.ts` 支持离线运行真实的 `activated` 处理器及登记校验。
