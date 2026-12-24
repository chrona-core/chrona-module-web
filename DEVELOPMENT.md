# web 源码与检查

本仓库维护应用源码及应用私有测试。Chrona 主仓只提供通用 kernel、宿主、CLI、SDK 与合同；不再保存应用源码、应用共享业务包或固定应用副本。应用间组合测试放在拥有者的 `integration/`，使用同级 `chrona-module-*` checkout；通用 kernel/宿主测试依赖使用同级 `Chrona/` checkout。这些路径用于开发组合，不是自动安装或运行应用的入口。

会话归 `chat` 模块管理；路由调用辅助 `applicationCall` 与分页遍历 `readItems` 统一由宿主注入的 `chrona` SDK 提供。

修改浏览器入口、样式或 SDK 后，运行 `bun run release:browser`，同步 `runtime/*.js`、`sdk/build-page.js`、`style.css` 及 `browser-assets.ts` 中的资源摘要。`web.catalog({ sdk: true })` 向创作工作区提供当前版本的构建器与类型声明。页面开发与验证见 [UI-DEVELOPMENT.md](UI-DEVELOPMENT.md)。

Web 的 `http.ts` 在实际 `chrona.serve` 入口挂载 `/api/web/auth/*`，其余 `/api/web/*` 在应用内检查 Bearer 或私有密码会话。前端改用同一路径。`web-host.json` 位于应用私有 dataDir，可配置本应用 `apiKey`（首次设置密码的 bootstrap key，文件须 mode 600）与 `publicUrl`；不从 kernel API key/环境配置取得浏览器权限。透传代理不提供真实 socket peer，因此无 bootstrap key 时不会把代理的 loopback 当作用户本机设置授权；首次设置须显式配置该 key。静态资源仍可直接显示登录页。密码 hash/会话存放在本应用 dataDir，须随该应用私有数据备份。

在源码目录运行 `chrona package prepare . --cache ../build-cache`，再用 `chrona package build . ../release/web --cache ../build-cache` 构建到新目录。标准构建器按 `build.config.ts` 生成 `web-entry.ts`、迁移和测试入口，校验并收集浏览器资源，写出 `module.json` 与 `chrona-material.json`。

在未配置 bootstrap key 且尚无密码时，私有数据 API 返回 503，不继承宿主 key 或匿名访问权；鉴权路由与静态登录页仍可访问。Web 与 MCP 均须在各自应用数据配置客户端权限。
