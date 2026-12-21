import { PANEL_SCRIPT } from './script.js'
import { PANEL_STYLE } from './style.js'

/** Zero-dependency HTML shell for the dev-only inspector served at `/__vue-static/`. */
export function renderPanelHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vue Static DevTools</title>
<style>${PANEL_STYLE}</style>
</head>
<body>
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
<script>${PANEL_SCRIPT}</script>
</body>
</html>
`
}
