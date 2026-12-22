import { PANEL_SCRIPT } from './script.js'
import { PANEL_STYLE } from './style.js'

export interface RenderPanelHtmlOptions {
  /** Base-aware URL for Vite's built-in `/__open-in-editor` endpoint (e.g. `/__open-in-editor` or `/sub/__open-in-editor`). */
  openInEditorUrl?: string
  /** Normalized project root path so `/__open-in-editor` resolves files even when `vite.config` root differs from `cwd`. */
  root?: string
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Zero-dependency HTML shell for the dev-only inspector served at `/__vue-static/`. */
export function renderPanelHtml(options: RenderPanelHtmlOptions = {}): string {
  const rawOpenUrl = options.openInEditorUrl ?? '/__open-in-editor'
  const safeOpenUrl =
    rawOpenUrl.startsWith('/') && !rawOpenUrl.startsWith('//') ? rawOpenUrl : '/__open-in-editor'
  const safeRoot = options.root ?? ''
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vue Static DevTools</title>
<style>${PANEL_STYLE}</style>
</head>
<body data-open-url="${escapeHtmlAttr(safeOpenUrl)}" data-root="${escapeHtmlAttr(safeRoot)}">
<header>
  <h1>Vue Static DevTools</h1>
  <div class="chips" id="chips"></div>
  <button class="theme" id="theme" type="button">明 / 暗</button>
</header>
<nav>
  <button id="tab-overview" type="button">站点总览</button>
  <button id="tab-components" type="button">组件编译对比与擦除分析</button>
</nav>
<main>
  <section id="overview"></section>
  <section id="components" class="hide">
    <div class="layout">
      <div>
        <input class="filter" id="cfilter" placeholder="过滤组件…">
        <div class="list" id="clist"></div>
      </div>
      <div id="detail"></div>
    </div>
  </section>
</main>
<div id="toast" class="toast hide" role="status" aria-live="polite"></div>
<script>${PANEL_SCRIPT}</script>
</body>
</html>
`
}
