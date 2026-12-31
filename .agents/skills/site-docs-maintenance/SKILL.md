---
name: site-docs-maintenance
description: >-
  Maintain and review the Vue Static Template multi-site documentation
  (`sites/{home,framework,lulu,hooks}` assembled into `sites/dist/`): author
  Vue 3-style API reference entries, tighten narrative guides, audit clickable
  relative cross-links, sync diagnostic/README doc URLs, and verify the built
  sites in the built-in browser. Use whenever editing `sites/*/src/data/`,
  `sites/*/src/pages/`, or updating API documentation routes and anchors.
---

# Site Docs & API Reference Maintenance

维护 4 个零耦合官方文档子站（`sites/{home,framework,lulu,hooks}` → 拼装输出 `sites/dist/`）的指南、API 参考、跨站相对链接与验收流程。

## 1. 四站拓扑与零跨站边界

| 子站目录 | 职责 | 路由前缀（中 / 英） | 独立资源目录（`build.assetsDir`） |
| --- | --- | --- | --- |
| `sites/home` | 产品总门户、404、总 `llms.txt` | `/` · `/en/` | `assets` |
| `sites/framework` | 框架指南、API 参考、Playground | `/framework/` · `/en/framework/` | `framework/assets` |
| `sites/lulu` | `@vue-static-template/lulu` 组件库文档 | `/lulu/` · `/en/lulu/` | `lulu/assets` |
| `sites/hooks` | `@vue-static-template/use` Hooks 文档 | `/hooks/` · `/en/hooks/` | `hooks/assets` |

- **源码零跨站引用**：禁止任何子站 `import` 其他子站的源码、样式或数据，不建立 `sites/_shared` 私有共享包；`sites/home` 保持零 `reactivity` 内核，CodeMirror 严格隔离在 `sites/framework` 的 Playground 页面。
- **默认哈希与压缩产物**：4 站统一跟随插件默认配置输出内容哈希与压缩后的 HTML、CSS 和 JS。

## 2. 指南与 API 严格分层（对齐 Vue 3 文档写作指南）

- **API 参考（`sites/framework/src/data/api/`，字典式跳读）**：
  - `/framework/api/`（`sites/framework/src/pages/framework/api/index.vue`）作为实时可筛选的框架符号总索引。
  - 按功能域拆页（不按 npm 包堆砌巨页），**严格一符号一 `H2` 与稳定锚点**（同步映射至右侧 TOC 与 `framework/assets/search-index-{zh,en}.json`）。
  - 单条 API 固定骨架：`一句话定义` → **类型**（纯 TS 签名，附属大接口放原生 `<details>` 折叠，0 B JS）→ **详细信息**（短句列表，不写长散文）→ **参数与选项**（复杂配置按职责分组表）→ **示例**（最小可复制）→ **参考**（可点击站内链接）。
  - 严禁把架构宣言、选型对照、长期非目标或工作流教程塞进 API 页。
- **指南与 Recipes（`sites/framework/src/data/docs/`，叙事与场景教学）**：
  - 承接设计理念、选型对照表、长期非目标与端到端实践。
  - 保持短句分段：单段避免塞入多个独立主题（超过 ~200 字即评估拆分为短段或 `bullets` 列表），消除段内与表格重复表述。
- **LuLu 与 Hooks 子站**：`sites/lulu/src/content/` 与 `sites/hooks/src/data/` 各自自治维护指南、演示、自治搜索索引、`llms.txt`、`llms-full.txt` 和单篇 `.md`。

## 3. 链接、排版与全仓同步护栏

- **禁止纯文本死引用**：禁止写「详见某某章」「（`/hooks/overview.html`）」等无法点击的引用；统一写相对路径 Markdown 链接（如同站 `[编译限制](./troubleshooting.html)`、`[usePage()](../api/page-macros.html#use-page)`，跨子站 `[Hooks](../../hooks/overview.html)`、`[LuLu UI](../../lulu/index.html)`），兼容 `SITE_BASE` 子路径与 `/en/` 部署。
- **反引号红线**：`h1`–`h4`、`th` 与 TOC 文本严禁含裸反引号 `` ` ``（受 `assertSiteDistAssetsAndBackticks` 门禁检查）。
- **链接同步与清理**：变更 API 或文档路由/锚点时直接替换，不留废弃路由兼容壳；同步更新：
  - `packages/core/src/diagnostics/catalog.ts`（路径前缀 `/framework/docs/...`、`/framework/api/...`）
  - `packages/vite-plugin/src/oxlint/index.ts`
  - `README.md` 与 `packages/*/README.md`
  - `skills/vue-static-template/SKILL.md` 与 `skills/lulu-static/SKILL.md`
  - `sites/*/src/data/llms.ts`、`tests/site/` 与 `packages/vite-plugin/tests/build-site.test.ts`

## 4. 改后校验与内置浏览器实机走查

1. **构建并跑静态门禁**：变更任意子站页面或路由后，先构建刷新 `.vue-static/routes.d.ts` 与 `sites/dist/`，再跑格式、Lint、类型检查与全站测试：
   ```bash
   SITE_BASE=/Vue-static-template/ pnpm build:site
   pnpm format:check && pnpm lint && pnpm typecheck
   pnpm exec vitest run tests/site packages/vite-plugin/tests/build-site.test.ts
   ```
   （Windows PowerShell 使用 `$env:SITE_BASE='/Vue-static-template/'; pnpm build:site; Remove-Item Env:SITE_BASE`；单站快速迭代可用 `pnpm --filter @site/framework build` 等。）
2. **内置浏览器实机走查**（涉及布局、样式、搜索筛选、折叠块或跨站跳转时执行）：
   - 先用根构建 `pnpm build:site` 生成 `sites/dist/`，启动本地预览服务 `pnpm preview:site`（或静态托管 `sites/dist/`）；
   - 覆盖 `1440×900`、`600×900`、`390×844` 三档视口检查门户首页、`/framework/`、`/lulu/`、`/hooks/` 及 `/en/` 对应页面跳转、明暗主题同步、自治 `⌘K` 搜索、无控制台报错与零死链；
   - 走查结束后及时关闭临时预览服务进程。
