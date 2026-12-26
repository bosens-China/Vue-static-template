---
name: site-docs-maintenance
description: >-
  Maintain and review the Vue Static Template documentation site (`site/`): author
  Vue 3-style API reference entries, tighten narrative guides, audit clickable
  relative cross-links, sync diagnostic/README doc URLs, and verify the built site
  in the built-in browser. Use whenever editing `site/src/data/{api,docs,use}/`,
  `site/src/pages/{api,docs,use}/`, or updating API documentation routes and anchors.
---

# Site Docs & API Reference Maintenance

维护 `site/` 文档站指南、API 参考与跨页链接的统一规范与验收流程。

## 1. 指南与 API 严格分层（对齐 Vue 3 文档写作指南）

- **API 参考（`site/src/data/api/`，字典式跳读）**：
  - `/api/`（`site/src/pages/api/index.vue`）作为实时可筛选的全站符号总索引。
  - 按功能域拆页（不按 npm 包堆砌巨页），**严格一符号一 `H2` 与稳定锚点**（同步映射至右侧 TOC 与 `command-index.json`）。
  - 单条 API 固定骨架：`一句话定义` → **类型**（纯 TS 签名，附属大接口放原生 `<details>` 折叠，0 B JS）→ **详细信息**（短句列表，不写长散文）→ **参数与选项**（复杂配置按职责分组表）→ **示例**（最小可复制）→ **参考**（可点击站内链接）。
  - 严禁把架构宣言、选型对照、长期非目标或工作流教程塞进 API 页。
- **指南与 Recipes（`site/src/data/docs/`，叙事与场景教学）**：
  - 承接设计理念、选型对照表、长期非目标与端到端实践。
  - 保持短句分段：单段避免塞入多个独立主题（超过 ~200 字即评估拆分为短段或 `bullets` 列表），消除段内与表格重复表述。

## 2. 链接、排版与全仓同步护栏

- **禁止纯文本死引用**：禁止写「详见某某章」「见 Recipes『…』」「（`/use/overview.html`）」等无法点击的引用；统一写相对路径 Markdown 链接（如 `[编译限制](./troubleshooting.html)`、`[usePage()](../api/page-macros.html#use-page)`），兼容 `SITE_BASE` 子路径部署。
- **反引号红线**：`h1`–`h4`、`th` 与 TOC 文本严禁含裸反引号 `` ` ``（受 `assertSiteDistAssetsAndBackticks` 门禁检查）。
- **链接同步与清理**：变更 API 路由或锚点时直接替换，不留废弃路由兼容壳；同步更新：
  - `packages/core/src/diagnostics/catalog.ts`
  - `packages/vite-plugin/src/oxlint/index.ts`
  - 相关 `packages/*/README.md`
  - `site/src/data/llms.ts` 与 `tests/site/`、`packages/vite-plugin/tests/build-site.test.ts`

## 3. 改后校验与内置浏览器实机走查

1. **刷新路由类型并跑静态门禁**：新增或变更 `site/src/pages/` 路由后，先构建一次站点刷新 `.vue-static/routes.d.ts`，再跑格式、Lint、类型检查与全站死链测试：
   ```bash
   pnpm --filter site build && pnpm format:check && pnpm lint && pnpm typecheck
   pnpm exec vitest run tests/site packages/vite-plugin/tests/build-site.test.ts
   ```
2. **验证子路径生产构建**：`SITE_BASE=/Vue-static-template/ pnpm build:site`（Windows PowerShell 使用 `$env:SITE_BASE='/Vue-static-template/'; pnpm build:site; Remove-Item Env:SITE_BASE`）。
3. **内置浏览器实机走查**（涉及布局、样式、搜索筛选、折叠块或批量跨页跳转时执行）：
   - 启动本地预览服务：`pnpm --filter site exec vite preview --port 4175 --strictPort --host 127.0.0.1 --bypass-lock`（后台常驻）；
   - 委派 `browser` 子智能体检查：`/api/` 实时搜索与分组切换、API 分页骨架与 `<details>` 展开、新增/改动跨页链接返回 200 且无控制台报错、亮/暗双色对比度；
   - 走查结束后及时关闭临时预览服务进程。
