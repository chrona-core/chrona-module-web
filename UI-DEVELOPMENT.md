# Chrona Web 应用页面开发

在页面、抽屉或对话框中从 `@chrona/web-ui` 导入 `ModuleSettings`。用 `<ModuleSettings fields={["history"]} />` 嵌入本应用指定设置，省略 `fields` 显示完整面板。不要嵌套在其他表单里。Web 根据声明选择开关、数字、文本、枚举、字符串列表或集合控件，合并应用提供的标签、凭据与行操作。筛选时不会附带其他字段和独立凭据。保存后用 `useModuleEvent("settings.saved", refresh)` 更新业务视图。顶层和集合行内的 `type: "strings"` 按项编辑，校验和写入均使用 `string[]`，不以逗号分隔。表达式和继承值只展示生效值与来源。集合行内的受保护字段只读，所在行不能删除，但其他字段仍可编辑。

先通过活动 Web 应用的 `catalog` 读取组件、运行时和登记约定。应用拥有页面和业务状态，Web 提供认证、导航、主题、路由及页面错误恢复。注册页面在同一 React 树中运行，拥有与 Web 外壳相同的浏览器权限。

## 构建与登记

从 `@chrona/web-ui` 导入组件，默认导出 React 组件或 `defineChronaPage(Component)`。在 `module.config.ts` 声明 `page: { entry: "src/App.tsx", styles: ["src/page.css"] }`，不手工固定 SDK 摘要，标准构建调用 `buildChronaPage` 生成 `javascript` 和可选 `css`，保留共享运行时的 ESM 导入。模块自写浏览器端 JS 的构建产物上限为 256 KiB。自写 CSS 上限为 64 KiB，主题色优先使用语义变量。

需要分开交付 npm 依赖时，在 `package.json` 的 `chronaPageVendorJavascript` 中按导入路径列出所需导出，例如 `{ "some-package": ["default", "namedExport"] }`，可用 `["*"]` 导出模块的全部命名导出。直接依赖须由 `bun.lock` 锁定。构建时将包根目录传入 `vendorRoot`，把返回的 `vendorJavascript` 保存为 `dist/` 下对应的文件，并在 `page-set` 同时传入这些文件的内容。使用动态 `import()` 时，浏览器在执行导入后再请求对应依赖文件。依赖样式可通过 `vendorStyles` 构建，随 `vendorCss` 注册，并以 `chronaPageVendorStyles` 记录对应的包入口供 Author 校验。

需要在多个 vendor 入口之间共享类身份（例如 CodeMirror）时，在 package.json 声明 `"chronaPageSharedChunks": true`。构建器生成的共享依赖也放在 vendorJavascript 中，一起登记。其他应用保持原来的单入口构建。

固定页面在 `module.config.ts` 的 `page.registrations` 按 ID 声明，SDK 自动调用 `web.page-set`。仅依赖运行状态的登记需要可重复执行的 `register` 处理器。页面声明包括 `title`、`layout: "document" | "workspace"` 和所用的应用 `tools`。可附 `description`、`icon`、JSON `props` 和 `content: { tool }`。用可选的 `localizations: { en: { title, description }, "zh-CN": { title, description } }` 提供入口文案。Web 按当前语言逐字段选择，缺少的字段使用顶层 `title` 或 `description`。基础设置在 `module.config.ts` 的 `settings` 声明，凭据与自定义操作可由 owner `settings` 工具补充。构建器合并 CSS 并拒绝 `@import`，Web 在样式响应中统一加上 `module-custom` 层及应用和修订号作用域。CSS 使用组件类和语义 token。

主页面的图标和双语入口文案由 `module.config.ts` 的 `metadata` 声明，从运行包的 `meta.json` 读取，字段约定见 [Author 开发说明](../chrona-module-author/DEVELOPMENT.md#应用展示元数据)。

要在「应用」页提供标签，登记 `match: { slot: "apps.tab" }`，省略 `surface` 或设为 `"page"`。标签地址为 `/apps?tab=<module>/<id>`，组件通过 `useModuleHost().props.embedded === true` 识别嵌入场景。独立页面仍可通过 `/p/<module>/<id>` 打开。详见 [Web 可执行页面](docs/web-executable-components.md#应用页标签)。

用 `useModuleHost()` 读取本页参数、调用声明工具、导航及生成同源内容 URL。页面需要传输文件时，登记 `transfer: { tool }`，用 `uploadFile(ref, file, signal)` 上传，用 `fileUrl(ref, true)` 生成下载地址。文件引用和读写权限由应用管理。

独立页面可用 `useModuleRoute()` 读取 `/p/<module>/<id>` 后的子路由和查询参数，通过 `navigate(segments, options)` 更新地址。用 `useModuleTranslation({ en, "zh-CN": … })` 读取模块词典，缺少中文条目时使用英文。

用 `useModuleQuery`、`useModuleMutation` 和 `useModuleEvent` 处理读取、变更和事件。副作用结果未知时保留原请求 key，查询原回执。页面卸载时释放自建监听器、定时器、媒体及对象 URL。

## 共享界面

- Author 页面模板默认生成紧凑列表。将生成的 `src/pages.ts` 中 `layout` 改为 `workspace` 可启用 `src/Workspace.tsx` 的列表与详情。`SplitWorkspace` 只管理应用导航，Web 保留全局导航。详情和列表分别滚动，手机选择后可返回。
- 工作台按需使用 `useModuleHost().renderSidebar?.({ drawer, onClose })`，无扩展时隐藏入口。根据容器宽度决定是否使用抽屉。提供摘要时单独以 `surface: "inline"`、`match: { slot: "workspace.sidebar" }` 和最少只读工具登记。模板通过 `provideSidebar` 显式启用，使用其他工作台验收。
- 文档用 `PageShell`、`PageHeader` 和 `SectionCard`。工作区用 `SplitWorkspace`、`WorkspaceHeader`、`ScrollArea` 和 `Composer`。由应用提供 `WorkspaceHeader.statusTone` 和 `Composer.onSubmit`。
- 使用共享的 Base UI 选择框、菜单、展开区和浮层。浮层继承所属模块的容器和布局样式。抽屉、对话框、警示确认、弹出菜单及通知依次叠放。使用 `useUnsavedChanges` 保护未保存草稿。
- 使用 `tokens.css` 中的语义色。主操作使用 `primary`，破坏性确认使用 `danger`，取消和拒绝使用 `outline` 或 `ghost`。
- 用 `bun run dev` 预览隔离夹具。浏览器检查 1440×900、1024×768 和 390×844，覆盖中英文、深浅色、空态、加载、错误和重试。窄屏检查横向滚动、底部输入框与导航栏位置。修改 Web 浏览器入口、样式或 SDK 后用 `bun run release:browser` 同步浏览器文件及摘要。运行 `chrona package prepare . --cache ../build-cache` 和 `chrona package build . ../release/web --cache ../build-cache` 生成 Web 运行包。
