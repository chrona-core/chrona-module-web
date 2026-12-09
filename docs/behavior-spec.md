# Web 预期表现表

> **规范依据**：[Chrona 预期表现表规范](../../Chrona/docs/specs/README.md)。只描述外部可观测行为；后续测试标题应引用 `[WEB-NNN]`。

- **模块 / 子系统**：`web`
- **仓库位置**：`chrona-module-web`
- **ID 前缀**：`WEB`
- **最近核对**：2026-12-05（HEAD `1203ac18e92057111c6856cb65f1740b1c67a446`，含核对时已有未提交及未跟踪的工作树改动）。

本次静态核对当前工作树源码、合同及真实测试断言，未运行测试、构建或浏览器。`tested` 表示已有该条正反例自动化断言，本次没有通过证据；`implemented` 表示已有实现但整条验证仍有缺口；`planned` 表示已有明确目标但尚未实现。无 `verified` 条目。现有测试标题尚未关联行为 ID。三个以 `.bun.test.ts` 命名的浏览器测试实际由 Playwright 执行，见 [bunfig.toml](../bunfig.toml) 和 [playwright.config.ts](../playwright.config.ts)。

---

## 1. 职责范围与非目标

- **职责范围**：Web 监听 `/` 与 `/api/web`，提供浏览器鉴权、owner API 路由、Today、应用目录与管理、Activity、全局及应用设置、Provider 设置；提供应用页面登记、资源、回调、事件、文件预览代理及共享 React UI/SDK。六个公开工具与授权见 [module.json](../module.json)，HTTP 入口见 [index.ts](../index.ts)、[http.ts](../http.ts)，页面路由见 [src/main.tsx](../src/main.tsx)。下表 HTTP 路径相对 `/api/web`，页面路径为浏览器绝对路径。
- **明确非目标（Out of Scope）**：Web 调用内核和应用的既有合同；内核掌管 Agent、真实权限、审批、配额、生命周期与凭据，应用掌管其业务、数据和副作用。Chat 页面由 Chat 登记，文件预览内容由 File Viewer 与 Provider 管理。可信注册页面在共享 React 树内运行，Web 的页面绑定检查不构成浏览器代码隔离。跨应用实际投递、运行终态与审批结果由相应拥有者核对。

---

## 2. 核心功能预期表现表

### 2.1 浏览器鉴权与会话安全

| ID | 场景 / 前置条件 (Given) | 触发动作 (When) | 预期表现 (Then) | 异常 / 边界表现 | 验证层级与用例 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| WEB-001 | 浏览器无密码状态或已配置密码 | `GET /auth/status`、`GET /bootstrap`、打开页面 | 返回可判定设置/登入状态；未认证 bootstrap 仅认证状态，认证后提供必要页面及概览数据 | 跨源 bootstrap 返回 403；单项预取失败记录原因并允许相应独立读取 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-001]` 验证匿名及登录数据、跨源拒绝、各预取失败、结构化失败日志及独立查询恢复 | `tested` |
| WEB-002 | 首次密码设置且 owner 已授权 | `POST /auth/setup-link`、`POST /auth/setup` | 有效设置链接一次性交换浏览器专用授权；并发首次设置仅一次成功 | 链接失效时提示停服并运行 `chrona setup --login-link`；已设密码时进入正常登录 | Browser `integration/initial-installation.browser-test.ts`（`[SETUP-011]`）；API `browser-auth.bun.test.ts` — `exchanges an unexpired setup link once for a browser-only grant`、`serializes concurrent first setup so exactly one password wins` | `tested` |
| WEB-003 | 首次设置需 owner 证明 | 请求首次设置 | 配置了 API key 时验证 owner 授权；本地无 key 时限本地可信初始化 | 无有效授权或来源不符合要求时拒绝，不改变密码状态 | API `browser-auth.bun.test.ts` — `requires the configured API key even from a loopback socket`、`without API_KEY requires a loopback socket and a local URL without proxy headers`、`denies proxy headers and nonlocal hosts even with a loopback socket` | `tested` |
| WEB-004 | 已有密码及会话 | `POST /auth/login`、`POST /auth/logout`，重启服务 | 正确密码登录可持久使用会话；退出后旧会话撤销 | 错误密码失败，过期和退出的会话重启后仍无效；会话有界、淘汰最旧 | API `browser-auth.bun.test.ts` — `persists only hashes with private modes and survives reopening`、`wrong password fails, expiry survives restart, logout persists revocation`、`session retention is bounded and evicts oldest sessions` | `tested` |
| WEB-005 | 已登录用户修改密码 | `POST /auth/password` | 验证当前密码后更新并撤销所有旧会话 | 缺少会话或当前密码错误拒绝；排队操作需重新核对有效会话 | API `browser-auth.bun.test.ts` — `password change requires session plus current password and revokes every old session`、`queued changes recheck revoked sessions` | `tested` |
| WEB-006 | 鉴权提交 | 提交密码 JSON | 严格 JSON、密码长度、字节上限和并发验证有界 | 超限、畸形格式和无效长度拒绝；尝试限流后恢复，未授权设置不消耗登录额度 | API `browser-auth.bun.test.ts` — `validates strict JSON and password length before hashing`、`caps JSON bytes even with a false Content-Length and rejects malformed/simple forms`、`bounds concurrent password verification and recovers after failures`、`isolates valid login attempts by socket peer and recovers after the window`、`unauthorized setup attempts do not consume the login limit` | `tested` |
| WEB-007 | 浏览器以会话 cookie 使用 HTTP | 调用鉴权和私有 API | 同源有效会话可访问，配置公开 HTTPS origin 时按该来源设置 cookie 安全属性；Device Access 可为已设置密码的 Web 实例建立独立的 Funnel HTTPS 入口，关闭首登和 bearer 授权 | 跨源与无权请求拒绝；私有 API 未配置鉴权时 503，未认证时 401；转发信息不授予 owner 身份 | API `browser-auth.bun.test.ts` — `uses the configured HTTPS origin behind a proxy without weakening owner setup or cookie checks`、`blocks cross-origin auth and cookie requests including same-site and fetch metadata`、`sets Secure only for the direct HTTPS URL, ignoring forwarding headers`、`keeps unconfigured private APIs unavailable while preserving endpoint exemptions`、`Web HTTP entry retains password sessions and same-origin authorization across restart`、`[DEVICE-004] Funnel serves only password-authenticated Web at its exact HTTPS origin` | `tested` |
| WEB-008 | 有持久鉴权状态 | 重启或读取状态 | 保存的是密码/会话校验材料而非明文，存储私有 | 损坏、非普通文件或超限状态拒绝，不回到首次设置流程 | Unit `browser-auth.bun.test.ts` — `[WEB-008]` 覆盖私有权限、重启、损坏、16 KiB 边界、非常规文件、软链接和硬链接 | `tested` |

### 2.2 Owner 聚合 API、设置与凭据

| ID | 场景 / 前置条件 (Given) | 触发动作 (When) | 预期表现 (Then) | 异常 / 边界表现 | 验证层级与用例 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| WEB-009 | 已鉴权 owner 或已授权调用方 | `GET /today`、工具 `today` | 返回审批、提醒、通知、应用问题、前台会话和运行状况，各事实归其来源 | 可选来源不可用通过 availability 明示，必要读取失败不当作空列表；无 schedule API 依赖 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-009]` 经真实 HTTP 及工具入口核对各来源、可用性标记、必要读取失败和鉴权；Unit `integration/today.bun.test.ts` 覆盖各必要来源异常及通知投影 | `tested` |
| WEB-010 | 应用有健康事实 | 查询 Today | 仅开放问题按最新事件排序，稳定并列顺序，最多 20 项，保留合同错误及下一步 | 已关闭恢复事实不列为问题；截断数据、缺时间或仅合同错误保持真实含义 | Unit `today-health.bun.test.ts` — `Today preserves public health ID order for incident ties, sorts by newest and bounds problems at 20`、`truncated health keeps open filtering, contract-only problems, recovered status and null timestamps`；Integration `integration/today.bun.test.ts` — `web uses listed health summaries and excludes closed recovered facts` | `tested` |
| WEB-011 | Today 需要快速内容加载 | `GET /today-content`、`GET /runtime` | Today 内容可先于运行探测返回，独立运行接口返回实际运行事实 | 无需等待未使用的健康计数或运行探测；必要数据出错显式失败 | Integration `integration/today.bun.test.ts` — `Today content does not wait for runtime probing or fetch unused health counters`；API `chat-api.bun.test.ts` — `Web routes owner requests through the SDK and rejects retired chat endpoints`（`test.ts` 的 today-content/runtime 断言） | `tested` |
| WEB-012 | 已安装有效 Chat 工作页 | `GET /recent-chat`、Today 会话区域 | 从原 Chat tool 读取最近未归档会话，按更新时间最多五个 | 未登记 Chat 时返回空；私有会话读取失败不伪造空结果 | API `chat-api.bun.test.ts` — `[WEB-012] Recent Chat`（`test.ts` 覆盖排序、五项上限、归档过滤、无页面与私有读取失败） | `tested` |
| WEB-013 | owner 查看审批决定 | `GET /approvals`、`POST /approvals/:id/resolve` | 查询现有审批并按对应审批提交 approve/deny，推送更新 | 非法决定或额外的授权范围字段返回 400，不发起内核动作；失败显式返回 | API `chat-api.bun.test.ts`（`[WEB-013]`，`test.ts` 覆盖查询、决定、输入拒绝、SSE 刷新及内核读取和提交失败） | `tested` |
| WEB-014 | owner 查看应用及运行活动 | `GET /modules`、`GET /runs`、`GET /activity?module&before`、`GET /modules/:id/diagnostics` | 从实际拥有者读取应用详情、运行、通知活动与指定应用诊断，活动支持筛选与翻页 | 读取失败显式显示，未知应用不能归入其他诊断 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-014]` 验证独立查询、活动过滤和游标、精确诊断目标及各读取失败 | `tested` |
| WEB-015 | owner 查询某应用或系统目录 | `GET /modules/:id/overview`、`GET /modules/:id/summary`、`GET /system-apps` | 支持名称和 ID，返回生命周期、Git 和发现的工具合同；内核目录仅按实际合同分组；普通应用保持应用身份 | 未知应用 not_found；摘要不等待活动/诊断；缺失活动为 null、成功无记录为空；其他应用诊断不得归入；读取失败传播 | Unit `app-overview.bun.test.ts` — `app details resolve names and ids and preserve lifecycle, Git and discovered contract metadata`、`detail summary does not wait for activity or diagnostics`、`kernel directory groups only the known kernel namespaces from actual reachable contracts`、`kernel metadata cannot be inferred from ordinary apps or absent contracts`、`Agent, Web, Notify and Author remain ordinary app overviews`、`undiscovered activity is null; successful empty reads preserve empty states`、`kernel activity is read only when its exact tool is discovered`、`unrelated diagnostic rows are never attributed to the requested app`、`unknown apps are not_found without diagnostics or activity reads`、`failed discovery and discovered reads reject instead of reporting empty or missing data` | `tested` |
| WEB-016 | owner 查找和调用应用工具 | `GET /tools?query`、`POST /call` 普通请求 | 按用户可见合同发现，向实际目标发起调用；支持名称和精确应用 ID 目标，保留嵌套 JSON 参数 | 未发现或保留治理接口拒绝，已退休 Chat/历史/调度等路由返回 404 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-016]` 验证发现、名称及精确 ID 调用、嵌套参数、目标绑定、内核拒绝及旧路由 | `tested` |
| WEB-017 | owner 发起合法生命周期操作 | `POST /modules/:id/disable`、`enable`、`remove`、`rollback` | 精确应用 ID 和回滚 hash 交给内核，实际暂停/恢复或审批事实可核对，操作后通知页面刷新 | 仅 POST 控制；普通应用或 Provider 不获得 owner 权限；删除按内核审批和数据保护处理，失败保留原因 | Integration 局部 `integration/module-lifecycle.bun.test.ts` — `ordinary web owner controls pause and resume, audits the user and keeps retired schedules cancelled`、`ordinary modules and Provider cannot acquire owner lifecycle access; internal status changes audit Chrona`、`web removal approval backs up data, removes the app and schedules, and cleans its registered page`；API `chat-api.bun.test.ts` — `Web routes owner requests through the SDK and rejects retired chat endpoints`；`integration/author-upgrade.browser-test.ts`（`[WEB-017]`，真实回滚确认、审批、原版本和数据恢复，GET 拒绝，未批准 hash 返回 `failed` 回执且原版本保持）；生命周期路由每次生成新 key，丢响应后缺原请求核对入口 | `implemented` |
| WEB-018 | owner 修改全局治理设置 | `GET/POST /settings` | 读取内核时区、任务超时、模块模型硬上限、唤醒间隔及用量；只更新传入合法字段，空对象仅读取 | 非法及退休字段或应用业务字段在写入前拒绝，内核读写错误传播，不触及应用设置 | Unit `settings.bun.test.ts` — `global settings reads kernel governance without application discovery or projections`、`global saves only supplied kernel settings and empty input is read-only`、`global settings forwards the wake interval and rejects retired caps`、`global settings rejects app fields before any write, even mixed with valid kernel fields`、`kernel write and read failures propagate without touching applications` | `tested` |
| WEB-019 | owner 查看 Provider | `GET /providers` | 聚合已登记和已配置 Provider，显示各自模型及检查状态，不返回凭据值 | 删除远端后移除旧登记；远端清单读取失败仍保留原登记；单个检查失败隔离、模型分页有界 | Unit `provider-dashboard.bun.test.ts` — `groups registered and configured providers without exposing credentials`、`hides old Remote registrations after deletion and retains them when the host list fails`、`isolates each failed inspection and bounds model pagination` | `tested` |
| WEB-020 | owner 管理应用凭据 | `GET /credentials`、`POST /secrets/:name`、`/remove`、`/authorize` | 只列凭据状态；提交新值按字段合并、移除可按字段、授权按明确声明和账号交给内核 | 普通应用工具路由不提供凭据治理；失败返回明确错误，值不从设置读取回显 | `API` `chat-api.bun.test.ts`（`[WEB-020]`，验证身份、状态列表、合并、移除、授权参数、失败与通用入口隔离）；`Integration` `../Chrona/packages/kernel/src/system/system-secrets.bun.test.ts`、`../Chrona/packages/kernel/src/secrets/oauth.bun.test.ts`（真实状态投影、字段操作和声明绑定的 OAuth 授权） | `tested` |
| WEB-021 | 应用已声明 owner-only `settings` 工具 | `GET/POST /modules/:id/settings` | 返回支持状态、凭据配置状态及声明式版本 1 设置；读取、写入、校验、条目动作调用原应用且绑定已发现合同 | 未知应用/不支持写入 404，非法操作 400、无效应用响应 503；过期工具或权限拒绝；旧设置页面登记不参与 | Unit `settings-pages.bun.test.ts` — `legacy settings registrations are ignored while existing work pages load after restart`、`settings preserve active-owner and tool identity checks across pause, description upgrades and owner recreation`；Integration `integration/settings-page.bun.test.ts` — `actual Web owner call saves Pi form through configure's live callback; revoked callers cannot write`；`API` `chat-api.bun.test.ts`（`[WEB-021]`，驱动 `test.ts` 验证所有设置动作、原合同绑定、仅公开凭据状态、非法请求、无工具/无权限和无效响应） | `tested` |
| WEB-022 | 声明式设置包含凭据绑定及集合 | 应用返回表单并保存 | 支持版本 1 凭据绑定，声明可包含凭据/OAuth 绑定与集合字段，不把 secret 标量当集合成员 | 非法绑定/集合结构拒绝 | Unit `inline-settings.bun.test.ts` — `declarative credential bindings extend version 1 and keep secret scalars out of collections` | `tested` |

### 2.3 应用页面登记、资源隔离与文件预览

| ID | 场景 / 前置条件 (Given) | 触发动作 (When) | 预期表现 (Then) | 异常 / 边界表现 | 验证层级与用例 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| WEB-023 | 活动应用登记工作页 | 工具 `page-set` | 以真实应用、版本、页面 ID 绑定组件及回调，返回 id/revision；支持文档/工作区布局、基础元数据 | 身份/版本或自有工具不符、源无效、每版本超过 20 页拒绝 | Unit `lifecycle.bun.test.ts` — `[WEB-023]` 覆盖登记回执、两个布局、归属、非法源、容量及版本隔离 | `tested` |
| WEB-024 | 应用使用 SDK 构建页面 | `buildChronaPage`、`page-set` | 默认导出 React 组件，经共享 runtime 导入，页面自写 JavaScript ≤256 KiB，CSS ≤64 KiB；依赖文件和样式单独计量 | 超限、无效导入或内联另一套 React 拒绝；依赖错配不登记 | `Unit` `lifecycle.bun.test.ts`（`[WEB-024]`，登记与重启实测 JavaScript 256 KiB、CSS 64 KiB 及超出 1 字节，拒绝内联 React、非法导入与依赖错配，并保留原登记；单独计量 npm 依赖）、`registered-page-css.bun.test.ts`（构建器 CSS 上限） | `tested` |
| WEB-025 | 页面提供回调和图片内容工具 | `page-set`、重新读取登记 | 工具输入合同及真实拥有者绑定页面版本；编辑描述可保留绑定；内容工具接受 ref | 回调合同实际变化需重新登记；缺少可供 Web 调用的工具、内容工具要求额外字段拒绝 | Unit `lifecycle.bun.test.ts` — `tool contract changes invalidate callbacks; editorial descriptions preserve them`、`contract fingerprints preserve property names and literal values that resemble schema annotations`、`content registration requires a ref input and rejects other required parameters`、`nested tool inputs remain JSON objects, and exact prefixes determine ownership` | `tested` |
| WEB-026 | 应用登记页面、弹窗或内联表面 | `page-set` 的 surface/match；`GET /pages?surface` | 内联表面必须绑定支持的 Chat 代码语言/工具结果匹配条件；普通导航、弹窗、内联分别发现当前版本 | 不合法或缺少匹配条件时拒绝登记；无匹配或多重匹配保留默认显示 | `Unit` `page-inventory.bun.test.ts`（`[WEB-026]`，验证匹配条件、登记拒绝、不同 surface 和当前版本）；`Browser` `chat-viewport.browser-test.ts`（`[WEB-026]`，代码及工具结果匹配，缺失、重复登记与资源失败恢复原显示）；`integration/tool-apps.browser-test.ts`（`[WEB-026]`，真实 Mermaid 和 File Viewer 安装、登记和升级） | `tested` |
| WEB-027 | 已有注册页面及当前应用版本 | 工具 `pages`、`page-remove` | 返回调用应用当前版本页面元数据；只移除其本版本页面并返回 removed | 未登记页面移除返回 false，非当前身份/版本拒绝 | API `chat-api.bun.test.ts`（`[WEB-027]`，`test.ts` 覆盖页面元数据、幂等及身份和版本隔离） | `tested` |
| WEB-028 | 应用作者需要活动 Web 合同 | 工具 `catalog`，可选 sdk=true | 返回共享运行时、组件、规则；请求 SDK 时包含当前构建 JS、类型声明及运行时导入映射 | SDK 文件读取失败显式报错；不请求 SDK 时省略材料 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-028]` 验证实际目录合同、SDK JS、两种类型声明及导入映射；Unit `lifecycle.bun.test.ts` — `[WEB-028]` 验证默认省略和请求材料时读取失败 | `tested` |
| WEB-029 | owner 导航或读单页面 | `GET /pages`、`GET /pages/:module/:id` | 只展示当前活动版本、匹配真实合同的页面；页面详情提供登记制品和 revision，列表提供元数据 | 暂停、旧版本或工具变化不列出；详情冲突 409、未知 404，失败不抹去有效登记；恢复/回滚恢复对应页面 | Unit `lifecycle.bun.test.ts` — `pause, resume, restart, owner replacement and rollback retain exact version ownership`；`page-inventory.bun.test.ts` — `next navigation read rechecks visibility, exact prefixes and identities while permitting description upgrades`、`discovery and authoritative inventory failures fail closed and never erase registrations`、`shared discovery preserves executable page version and revision pins`；API `chat-api.bun.test.ts` — `Web routes owner requests through the SDK and rejects retired chat endpoints`（`test.ts` 页面读取断言） | `tested` |
| WEB-030 | 多个应用页面被并发读取 | 页面导航、登记及读取交错 | 导航每次发现所用合同，单页按应用发现；不相关页面可并发读取，登记保持一致，后续读取检查最新事实 | 发现失败保持原登记，失败后写入可继续；空或暂停页面不启动工具发现；整体清单不可用时按应用有界查询 | Unit `page-inventory.bun.test.ts` — `navigation discovers all apps once per operation while individual page reads keep filtered discovery`、`empty or paused navigation never starts discovery`、`unrelated oversized inventory falls back to current filtered discovery once per page owner`；`read-concurrency.bun.test.ts` — `independent page and navigation reads overlap fresh authoritative inventories`、`a queued writer waits for earlier validation and precedes later reads`、`a rejected inventory releases the writer barrier without pruning registrations`、`per-app discovery overlaps, drains failures before mutation, and preserves registration order`、`overlapping reads serialize durable pruning without losing retained owners` | `tested` |
| WEB-031 | 已有页面登记需升级/回滚 | 新版本登记，重启及回滚 | 当前活动版本按自己的登记显示；旧格式保留供回滚，旧设置登记忽略 | 应用重建身份或版本不符时不可读取旧登记 | Unit `page-inventory.bun.test.ts` — `new registrations preserve the previous page format for rollback`；`settings-pages.bun.test.ts` — `legacy settings registrations are ignored while existing work pages load after restart`；`lifecycle.bun.test.ts` — `pause, resume, restart, owner replacement and rollback retain exact version ownership` | `tested` |
| WEB-032 | owner 打开已注册页面 | `GET /pages/:module/:id/source`、`/style`、`/:revision/source`、`/:revision/:vendorFile` | 仅当前 revision 的资源可读；JS 用正确 MIME，CSS 限定于页面应用及 revision；私有版本资源可缓存 | 旧 revision 返回 409，资源不存在 404；页面失败隔离并记录原因 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-032]` 验证实际资源路由、私有响应头、CSS 作用域、依赖、版本隔离及 404/409 日志；Browser `registered-page-browser.bun.test.ts` — `[WEB-032]` 验证失败隔离及过时资源响应 | `tested` |
| WEB-033 | owner 调用页面声明的工具 | `POST /call` 携带 page 标识 | 仅当前页面 revision、声明工具与真实目标匹配的回调调用原应用 | 过期页面或其他应用工具返回 409，不执行对应调用 | API `chat-api.bun.test.ts` — `Web routes owner requests through the SDK and rejects retired chat endpoints`（`test.ts` 的 pageCall、目标 pin、过期和错误工具断言） | `tested` |
| WEB-034 | owner 查看注册页面的图片 | `GET /pages/:module/:id/content` | 使用页面登记的内容工具读取该应用声明的有界栅格图片，保留正确 MIME 及安全响应头 | 未认证、非本应用引用、无内容工具、不支持类型或失效 revision 拒绝；不存在 404 | API `chat-api.bun.test.ts` — `Web routes owner requests through the SDK and rejects retired chat endpoints`（`test.ts` 的 content 断言与 `test-content.ts`）；`image.bun.test.ts` — `the existing API authentication rejects anonymous image requests before forwarding` | `tested` |
| WEB-035 | 已登录浏览器且 File Viewer 预览面可用 | `POST /file-preview` stat/list | 通过指定 Provider 获取真实目录/文件信息；目录列表、二进制元数据直接返回；可展示文件取得短期浏览器预览引用 | 未登记 File Viewer 或不支持预览 503；无效输入 400、Provider 权限/离线错误显式返回，引用池有界 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-035]` 经真实 HTTP、SDK 和回环 Provider 检查目录及文件类型、输入验证、权限/离线错误、未登记、不支持及 256 个引用的容量边界 | `tested` |
| WEB-036 | 有有效文件预览引用 | `GET /file-preview/:ref` | 同 owner 在有效期内按原文件 revision 读取允许的内容，支持 Range 和部分响应，内容私有且不缓存 | 过期/其他 owner 404，文件版本变化或 Provider 异常按合同失败，无效类型拒绝；预览到期需重开 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-036]` 验证 owner 隔离、私有缓存、原 revision、有效及超界 Range、Provider 异常、MIME 拒绝；Unit `file-preview.bun.test.ts` — `[WEB-036]` 验证两分钟到期边界 | `tested` |
| WEB-037 | 已认证浏览器订阅事件，应用发布事件 | `GET /events`、工具 `publish` | SSE 返回连接及心跳，事件携带真实调用应用身份、topic、时间和 payload；返回当前订阅数，已知失效域刷新对应查询 | 非应用发布或非法 topic 拒绝；断连取消订阅，事件为临时提示，重连后从 owner 事实读取 | API `chat-api.bun.test.ts` / `test.ts` — `[WEB-037]` 验证连接、心跳、发布身份、失效域、输入拒绝、断连清理及重连后查询；Browser `registered-page-browser.bun.test.ts` — `[WEB-037]` 验证七个域经实际 SSE 触发浏览器查询，检查未通知域 | `tested` |
| WEB-038 | 普通浏览器访问 shell、共享运行时或样式 | `GET` 页面/静态资源 | 页面返回统一 HTML 外壳和 import map，共享资源正确 MIME、内容安全策略；HEAD 无正文 | 资源不存在 404，未知/退休私有 API 不作静态页面返回 | API `chat-api.bun.test.ts`（`[WEB-038]`，`test.ts` 覆盖 HTML、import map、MIME、安全响应头、HEAD 和 404） | `tested` |

### 2.4 系统页面、响应式交互与跨模块场景

| ID | 场景 / 前置条件 (Given) | 触发动作 (When) | 预期表现 (Then) | 异常 / 边界表现 | 验证层级与用例 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| WEB-039 | 浏览器加载认证界面与设置密码表单 | 打开未登录页面、首次设置、登录或设置改密 | 根据状态展示登录、设置、授权/恢复路径；密码操作通过专用鉴权接口，表单使用适当 autocomplete | 缺少专用鉴权接口时明确失败，无通用工具替代；错误状态可读 | Unit `src/password-forms.bun.test.tsx` — `auth operations use only the dedicated host with exact password bytes and payloads`、`missing auth host fails explicitly without proxy fallback`、`status determines distinct login, setup, authorization and recovery forms`、`Settings exposes the shared password component with current and new autocomplete` | `tested` |
| WEB-040 | 已登录 owner 打开 `/` 或 `/today` | 阅读 Today | 显示待决定审批、提醒、应用问题、通知和会话入口；已完成或空事实有明确呈现，运行状态独立加载 | optional 来源不可用、必要读失败可辨识与重试；不能把失败展示为健康 | Browser `integration/chat-recovery.browser-test.ts`（`[WEB-040]`，真实审批与拒绝、应用问题、通知、原会话及来源降级）、`integration/reminder-notifications.browser-test.ts`（`[WEB-040]`，真实提醒及投递）、`react-pages-browser.bun.test.ts`（`[WEB-040]`，独立加载、日程不可用、运行时失败及成功重试） | `tested` |
| WEB-041 | owner 打开 `/apps`、`/activity`、`/modules` | 浏览已安装应用、已登记页面、应用/系统活动与固定入口 | 显示对应清单与系统活动页签，应用入口可固定/取消固定；已登记的 App Store 同时显示在应用页面卡片和「探索应用」入口 | 空清单有提示、读取失败重试；已停用页面无可用入口 | `Browser` 局部 `registered-page-browser.bun.test.ts`（`[WEB-041]`，三视口、两语言和两主题的 Apps/Activity、固定及取消固定、键盘进入系统活动页签）；全部清单的空态和读失败重试待补 | `implemented` |
| WEB-042 | owner 查看 `/modules/:id` 或 `/modules/system/:id` | 打开详情，切换 overview/settings/tools/activity 页签 | 显示应用实际概览、可用页面、状态、工具合同、版本/回滚、诊断和活动；有应用级设置及确认生命周期操作；系统详情按实际系统合同显示 | 未知应用可返回目录；失败或等待审批可辨识；没有支持的设置不展示可写表单 | Unit 局部 `system-pages.bun.test.ts` — `system pages, adapters and settings use the contracted UI surface`、`observed diagnostics and failures stay explicit`；Browser 待补全页签及生命周期确认 | `implemented` |
| WEB-043 | owner 打开 `/settings` | 编辑全局任务超时和定时器唤醒间隔，保存及清除 | 可保存合法可选超时与唤醒间隔，清除可选设置仍为有效状态 | 非法输入不递交；读写等待及失败可见 | Browser `settings-timeout.bun.test.ts` — `global Settings saves and clears the optional task timeout and timer interval across viewports`；Unit `settings.bun.test.ts` — `global settings forwards the wake interval and rejects retired caps` | `tested` |
| WEB-044 | owner 打开 `/settings` 或 `/settings/providers` | 查看全局治理、用量、用户密码、凭据和 Provider；进入应用设置 | 全局表单只编辑内核设置，另显示凭据配置/Provider 状态及相关应用入口；Provider 页面按实际登记和可配置项展示 | 无 Provider 或检查失败明确呈现；保存失败保留输入和状态；值不回显 | Unit 局部 `system-pages.bun.test.ts` — `system pages, adapters and settings use the contracted UI surface`；Browser `provider-dashboard.browser-test.ts` — `Provider Dashboard preserves responsive navigation, defaults and guarded settings`（局部）；全页五态及凭据操作待补 | `implemented` |
| WEB-045 | owner 已访问 `/p/:module/:id` 或 `/chat` | 加载已登记应用并导航 | 加载期间有骨架，页面在共享 shell 中使用共享 React/Query；资源失败显示重试，迟到资源不能覆盖已导航页面 | 加载失败不移除 shell；页面不可用引导检查应用 | `Browser` `registered-page-browser.bun.test.ts`（`[WEB-045]`，骨架、共享 React/Query、失败重试、保留 shell、晚到资源隔离及不可用页面返回应用清单） | `tested` |
| WEB-046 | owner 从注册工作页打开应用设置 | 点击设置，保存后重开 | 同一应用声明式表单在管理页与工作页设置抽屉读取同一持久设置；保存后可见新值 | 未支持工具且无凭据不展示设置按钮；失败或未保存离开需可继续处理 | `Browser` `registered-page-browser.bun.test.ts`（`[WEB-046]`，管理页保存后注册工作页抽屉读取同一设置，提交失败保留修改，确认继续编辑或放弃，重开恢复已保存值，未支持设置且无凭据时隐藏设置按钮） | `tested` |
| WEB-047 | 页面调用共享 modal/inline 功能 | 从应用打开注册弹窗、渲染 Chat 代码或工具结果 | 匹配的注册组件使用自己的工具与属性，弹窗关闭或导航后卸载；无可用/唯一匹配内联组件时原内容保留 | 资源错、缺失或版本改变时可返回默认显示或复制入口 | `Browser` 局部 `chat-viewport.browser-test.ts`（`[WEB-026]`，两种内联匹配、缺失/重复登记及资源 404 回退）；`integration/tool-apps.browser-test.ts`（真实 Mermaid 内联、File Viewer 弹窗和升级后登记）；完整卸载、所有资源错误及版本切换回退待补 | `implemented` |
| WEB-048 | 用户访问历史链接或正在编辑设置 | 路由导航、前进后退、关闭页签 | `/today`、旧 `/apps/:id`、`/chat/new`、`/conversations` 按现有导航规则跳转，保留适用查询参数；未保存编辑离开需确认 | 拒绝跨 origin 的内部导航；取消离开保留原编辑，退休 history/sessions 页提供返回入口 | `Browser` 局部 `registered-page-browser.bun.test.ts`（`[WEB-048]`，Today、旧应用及 Chat 路由保留查询参数，关闭脏表单及后退时可保留编辑或放弃，前进恢复原页面）；`chat-viewport.browser-test.ts`（旧 History、Sessions 返回入口）；关页签和跨 origin 拒绝待补 | `implemented` |
| WEB-049 | 使用共享数据 hooks 的应用 | 读取、修改和切换 workspace | 各查询独立加载，草稿、焦点及阅读位置连续；bootstrap 与 shell/settings 共享同一页面清单缓存 | 失败查询不会把其他页面数据改为空或覆盖草稿 | Browser `react-pages-browser.bun.test.ts` — `React queries and workspace preserve independent loading, drafts, focus and reading position`；Unit `page-read-sharing.bun.test.ts` — `bootstrap pages share the same cache entry as shell and settings reads` | `tested` |
| WEB-050 | 应用使用共享 mutation 和原请求回执 | 提交写入、结果未知时核对 | 稳定请求 key、已结和未结状态可辨识，按原请求核对 | 不自动将未知效果当作成功；重新打开保留待查回执，业务失败显示原因 | Browser 待补重载、并发、终态及数据丢失反例；[src/receipts.tsx](../src/receipts.tsx)、[src/module-host.tsx](../src/module-host.tsx) | `implemented` |
| WEB-051 | 应用使用共享 UI 组件 | 渲染 Workspace、Composer、Tabs、消息和 Diff | 共享可访问侧栏、消息、页签和输入组件；统一 diff 展示行差异和统计 | 空区间及代码内容安全渲染；无变更时显示空态 | Unit `src/workspace.bun.test.tsx` — `shared React workspace composes accessible sidebar, message, tabs and composer`、`unified diff escapes code and counts changes across files and zero-length hunks` | `tested` |
| WEB-052 | 应用渲染 Markdown | 展示标题、任务、列表、代码和自定义代码渲染 | 保留正文结构与安全内联格式；代码渲染器收到解析后的语言及源码 | 内联代码不被替换为块渲染，文本以安全格式显示。默认表格显示前八行，用户可展开剩余行；宽表仅在横向溢出时滚动 | Unit `src/markdown.bun.test.tsx` — `shared Markdown preserves headings, tasks, lists, code and safe inline formatting`、`code renderer receives the parsed language and source without changing inline code` | `tested` |
| WEB-053 | Mind 已登记且当前显示另一应用页面 | 点击反馈此页 | 链接保留实际展示的应用版本及选中会话路径，打开 Mind 反馈入口 | 反馈导航不携带页面正文 | Unit `feedback-link.bun.test.ts` — `feedback navigation carries exact displayed app version and selected conversation route, without page content` | `tested` |
| WEB-054 | 本地工作区图片由 Agent 拥有 | Web 与应用完成文件上传/交付 | 图片 MIME 通过所属 Agent 回执保持 | 边界和归属由实际拥有者处理，Web 不将历史附件辅助测试等同当前 API | `Integration` `integration/workspace-files.bun.test.ts`（`[WEB-054]`，真实 Agent admission 回执保留图片 MIME 和原字节）；`integration/chat-recovery.browser-test.ts`（`[WEB-054]`，三视口浏览器流程验证图片属于原 Chat 会话，其他会话不能读取） | `tested` |
| WEB-055 | 页面或组件处于五种状态 | 访问 Web 系统页面 | 空、加载、错误、等待、完成均有明确可见表现和主要操作，见第 4.1 节 | 区分失败、无内容、后台处理和用户待决定；恢复不重复提交 | Browser/Manual 待补全页五态验收 | `implemented` |
| WEB-056 | owner 从桌面、平板及手机访问 | 按第 4.2 节逐页交互 | 三视口下主操作、导航和控件可用，无横向滚动，两语言和两主题可读 | 长标题、表单、弹窗、工作区、等待状态不遮挡操作 | Browser 局部 `registered-page-browser.bun.test.ts` — `registered workbench geometry, navigation and settings across three viewports`、`react-pages-browser.bun.test.ts` — `React queries and workspace preserve independent loading, drafts, focus and reading position`；全系统页面与五态、截图验收待补 | `implemented` |
| WEB-057 | 用户 API 或后台来源失败 | 读取/提交/资源加载 | 错误以约定状态或页面错误反馈呈现，结构化日志保留失败原因和相关动作 | 未知错误返回失败，禁止把未知外部效果当成功；需按原回执核对，尚需生命周期重试合同补齐 | `API` `test.ts`（`[WEB-035/036]` 对应测试覆盖 Provider 拒绝、离线、过期和文件变化）；`Browser` `integration/chat-recovery.browser-test.ts`（`[JOURNEY-004]`，原文件与附件读取冲突、拒绝及恢复）、`integration/author-upgrade.browser-test.ts`（迁移失败、原审批和版本状态）；生命周期原请求核对及结构化日志全覆盖待补 | `implemented` |
| WEB-058 | 内核生命周期写入的回执因连接中断未知 | 用户重新打开原操作 | 原请求和原效果可以核对，已确认动作只结算一次，显示待核对状态直至实际结果 | 原操作未知时不自动再次发起新生命周期命令；独立操作仍可继续 | Integration/Browser 待补生命周期可核对请求标识、未知状态及恢复；当前入口每次创建新 key | `planned` |
| WEB-059 | Notify 与 Web 已独立安装且存在待审批事实 | 调用 `today` | 聚合真实 Notify 更新与原审批，继续保留待审批状态 | Web 停用时其工具不可用，内核运行读取继续可用 | Integration `integration/overview-routing.bun.test.ts` — `web.today routes through the real web and notify modules without recursion or moving decisions` | `tested` |
| WEB-060 | 应用登记材料准备由 Author 检查 | 使用活动 Web SDK 检查登记和业务合同 | 实际激活 handler 以当前 caller 和版本登记页面；检查能够报告工具缺失和输出不一致 | 不可见工具、额外参数或未提供模拟的依赖调用失败 | Unit `registration-test.bun.test.ts` — `actual activated handler registers a page with caller, active version and own tool pins`、`business smoke check catches a missing handler and output contract mismatch before submission`、`registration harness rejects invisible tools, extra arguments and unmocked calls` | `tested` |
| WEB-062 | 活动应用登记默认标题和可选的中英文标题及简介 | 用户打开应用页、搜索或切换语言 | 卡片与固定入口使用当前语言。搜索匹配当前语言的标题和简介，以及模块标识。旧页面登记按字段回退到默认文案 | 拒绝未知语言、空值和超长文案。保留旧版登记供回滚 | `page-inventory.bun.test.ts`、`registered-page-browser.bun.test.ts` | `tested` |
| WEB-061 | **归档模块遗留浏览器套件清理与 Mind 工作台验收切换**。`memory-local` 已暂停归档，Mind 承担长期记忆与偏好 | 维护并运行 Web 浏览器集成验收套件 | 退役归档 `memory-local` 的设置浏览器套件。在三种视口覆盖真实注册 `/p/mind/main` 的五态、应用连接审阅、交付对账及 Chat `Learning scope` 菜单的指针可达性 | 套件运行无需归档模块。连接授权前零写入。交付 `unknown` 时只核对原回执。`.shell-header` 为 Chat 菜单留出操作空间 | `Browser` `integration/mind-workbench.browser-test.ts`（`[WEB-061]`、`[MIND-041]`、`[MIND-042]`）；`integration/mind-consent.browser-test.ts` 补充英文 Chat 菜单指针测试 | `tested` |

---

## 3. 模块级不变量与状态转换

- **WEB-001～WEB-008 / WEB-039**：未认证 → 允许的首次设置或登录 → 已认证 → 退出/到期/改密撤销。私有数据、凭据与资源须经 Web owner 鉴权；凭据读取保持状态信息，值仅在所属授权动作中使用。
- **WEB-023～WEB-034**：真实调用者、应用版本、页面 revision 与声明回调共同确定可见页面及资源。已暂停或身份失配的登记不能用于当前访问；恢复或回滚须核对原登记及实际活动版本。可信页面共用运行时，应用销毁或切换页面时清理其资源。
- **WEB-029～WEB-033 / WEB-045 / WEB-049**：登记失败保持既有有效数据；并发读取、旧回调及迟到页面资源不能覆盖当前身份、版本和较新导航；暂不可用与真实空列表区分。
- **WEB-013 / WEB-017 / WEB-050 / WEB-057**：审批和生命周期依据实际内核事实；独立查询不受慢查询阻塞。待审批、处理中、失败及实际结束分别呈现，未知外部效果应保留原请求核对，禁止猜测重放；当前生命周期 HTTP 入口每次生成新 key，丢回执后的明确原请求核对尚需目标补齐。Run 队列的终态释放、预算与公平性归内核；Web 的审批/运行可见状态不得将未知标作完成。
- **关联全局不变量**：[系统不变量](../../Chrona/docs/specs/invariants.md)中的 `INV-001`、`INV-002`、`INV-003`、`INV-010`、`INV-012`、`INV-022`。

---

## 4. UI 与交互预期

### 4.1 必需状态覆盖

| 状态 | 预期可见表现 | 主要操作 / 下一步 | 验证用例 |
| :--- | :--- | :--- | :--- |
| **空态 (Empty)** | Today 无待决定/提醒/更新、应用无页面、活动或 Provider 空数据均有明确提示 | 前往应用、设置 Provider 或开始对话；未登记页可检查应用 | WEB-040～045/055，Browser 待补各页空态 |
| **加载态 (Loading)** | 认证、页面登记读取、组件资源、Provider 目录和独立表单加载反馈，shell 保持稳定 | 等待或独立导航，不重复提交 | WEB-001/045/049/055，Browser 局部资产加载及独立查询，待补全页 |
| **错误态 (Error)** | API、认证、应用不可用、资产或设置保存失败有可理解原因；没有可信数据时不显示成功健康 | 重试、重新登录、返回应用目录；保留输入 | WEB-039～050/055/057，Browser 局部资源失败及重试，待补权限/设置失败 |
| **等待态 (Waiting)** | Today 待审批突出决定按钮；生命周期、应用请求、登录或设置提交显示处理中或原请求待核对 | 选择批准/拒绝，继续查看或按原请求核对 | WEB-013/017/040/042/050/055，Browser 待补完整待决定及未知结果 |
| **完成态 (Done)** | 已登录、已加载页面、已完成保存、实际生命周期结果与活动记录可见 | 继续操作、查看应用/活动、打开实际结果页 | WEB-039～050/055，Browser 局部设置保存及页面加载；待补审批与生命周期终态 |

### 4.2 布局与文案检查

- [ ] 英文优先，支持中文和明暗主题；避免无业务意义的内部术语。检验表单、页签、导航、确认框、抽屉、弹窗的键盘可操作性。
- [ ] `1440×900`、`1024×768`、`390×844` 下 Today、Apps、Activity、应用/系统详情、设置/Provider、登录及真实注册页面五态均可操作，主操作可见且控件对齐，手机无横向滚动；`[WEB-056]` 已覆盖三视口的主要导航、两语言和两主题的 Apps/Activity、真实注册工作页和设置入口，其他系统页面的全状态及截图待补。

---

## 5. 变更记录（仅记录行为级变更）

| 日期 | 涉及 ID | 变更说明 |
| :--- | :--- | :--- |
| 2026-12-05 | WEB-001～WEB-060 | 初版建立，按 HEAD 和已有工作树静态映射；待执行测试及独立浏览器验收 |
