import { describe, expect, it } from 'vitest'
import { compileSource, injectHtmlShell } from '../src/index.js'

describe('@vue-static-template/node HTML shell injection (injectHtmlShell)', () => {
  it('merges htmlAttrs, head.attrs, and body.attrs with smart class concatenation and boolean handling', () => {
    const shell = `<!doctype html>
<html lang="zh-CN" class="antialiased" data-remove="yes">
  <head class="head-base">
    <meta charset="UTF-8" />
  </head>
  <body class="bg-white">
    <!-- vue-static-outlet -->
  </body>
</html>`

    const out = injectHtmlShell(shell, {
      bodyHtml: '<main>Hello</main>',
      htmlAttrs: {
        class: 'dark antialiased',
        'data-theme': 'night',
        'data-remove': false,
        'data-skip': undefined,
        translate: true,
      },
      head: {
        attrs: { class: 'head-extra', 'data-head': '1' },
      },
      body: {
        attrs: { class: 'text-slate-900 bg-white', 'data-ready': true },
      },
    })

    expect(out).toContain(
      '<html lang="zh-CN" class="antialiased dark" data-theme="night" translate>',
    )
    expect(out).not.toContain('data-remove')
    expect(out).toContain('<head class="head-base head-extra" data-head="1">')
    expect(out).toContain('<body class="bg-white text-slate-900" data-ready>')
  })

  it('supports head and body slot injection with metas, links, styles, scripts, tags, and prepend/append order', () => {
    const shell = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
  </head>
  <body>
  </body>
</html>`

    const out = injectHtmlShell(shell, {
      bodyHtml: '<main id="content">Body</main>',
      styleHrefs: ['./assets/css/pages/index.css'],
      scriptSrcs: ['./assets/js/pages/index.js'],
      head: {
        metas: [{ name: 'robots', content: 'index,follow' }],
        links: [{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
        styles: [
          'body { margin: 0; }',
          { content: '.hero::after { content: "</style>"; }', attrs: { id: 'uno-css' } },
        ],
        scripts: [
          'https://cdn.example.com/head.js',
          {
            type: 'importmap',
            content: JSON.stringify({ imports: { 'lodash-es': 'https://esm.sh/lodash-es' } }),
          },
        ],
        tags: [
          {
            tag: 'meta',
            attrs: { name: 'first-meta', content: 'top' },
            position: 'prepend',
          },
          '<!-- custom-head-comment -->',
        ],
      },
      body: {
        scripts: [
          { src: 'https://cdn.example.com/analytics.js', defer: true },
          'window.__BOOT__ = "</script>"',
        ],
        tags: [
          {
            tag: 'div',
            attrs: { id: 'banner' },
            children: 'Top Banner',
            position: 'prepend',
          },
          {
            tag: 'footer',
            children: 'End Footer',
            position: 'append',
          },
        ],
      },
    })

    const headOpenIdx = out.indexOf('<head>')
    const prependMetaIdx = out.indexOf('<meta name="first-meta" content="top" />')
    const charsetIdx = out.indexOf('<meta charset="UTF-8" />')
    expect(prependMetaIdx).toBeGreaterThan(headOpenIdx)
    expect(prependMetaIdx).toBeLessThan(charsetIdx)

    expect(out).toContain('<meta name="robots" content="index,follow" />')
    expect(out).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />')
    expect(out).toContain('<style id="uno-css">')
    expect(out).toContain('<\\/style>')
    expect(out).not.toContain('content: "</style>"')
    expect(out).toContain('<script src="https://cdn.example.com/head.js"></script>')
    expect(out).toContain('<script type="importmap">')
    expect(out).toContain('<!-- custom-head-comment -->')

    const bodyOpenIdx = out.indexOf('<body>')
    const bannerIdx = out.indexOf('<div id="banner">Top Banner</div>')
    const contentIdx = out.indexOf('<main id="content">Body</main>')
    const moduleScriptIdx = out.indexOf(
      '<script type="module" src="./assets/js/pages/index.js"></script>',
    )
    const analyticsIdx = out.indexOf(
      '<script src="https://cdn.example.com/analytics.js" defer></script>',
    )
    const footerIdx = out.indexOf('<footer>End Footer</footer>')

    expect(bannerIdx).toBeGreaterThan(bodyOpenIdx)
    expect(bannerIdx).toBeLessThan(contentIdx)
    expect(moduleScriptIdx).toBeGreaterThan(contentIdx)
    expect(analyticsIdx).toBeGreaterThan(moduleScriptIdx)
    expect(footerIdx).toBeGreaterThan(analyticsIdx)
    expect(out).toContain('<\\/script>')
  })

  it('supports HtmlInjectionItem[] shorthand and escapes style/script tag descriptors safely', async () => {
    const result = await compileSource(
      `<script setup lang="ts">
definePageMeta({
  title: 'SEO Title',
  description: 'SEO Desc',
  meta: {
    'og:type': 'article',
    author: 'Team',
  },
})
</script>
<template><div>Hi</div></template>`,
      {
        template: true,
        head: [
          { tag: 'style', children: '/* </STYLE> */ .a { color: red; }' },
          { tag: 'script', children: 'const s = "</SCRIPT>"' },
        ],
        body: ['<noscript>Enable JS</noscript>'],
      },
    )

    expect(result.html).toContain('<title>SEO Title</title>')
    expect(result.html).toContain('<meta name="description" content="SEO Desc" />')
    expect(result.html).toContain('<meta property="og:type" content="article" />')
    expect(result.html).toContain('<meta name="author" content="Team" />')
    expect(result.html).toContain('<\\/style>')
    expect(result.html).toContain('<\\/script>')
    expect(result.html).toContain('<noscript>Enable JS</noscript>')
  })

  it('preserves pre-existing HTML entities and > inside quoted attributes without double-escaping', () => {
    const shell = `<!doctype html>
<html lang="en" data-brand="A &amp; B" data-arrow="x > y" data-json='{"k":"v"}' data-raw=plain disabled>
  <head data-arrow="a > b">
    <meta charset="UTF-8" />
    <meta name="description" content="old > desc" />
  </head>
  <body>
    <!-- vue-static-outlet -->
  </body>
</html>`

    const out = injectHtmlShell(shell, {
      bodyHtml: '<main>Content</main>',
      lang: 'zh-CN',
      htmlAttrs: {
        'data-theme': 'dark & light',
        class: 'app-root',
      },
      meta: {
        description: 'Vue 3 -> Static HTML',
      },
      head: {
        tags: [
          {
            tag: 'meta',
            attrs: { name: 'first', content: '1' },
            position: 'prepend',
          },
        ],
      },
    })

    expect(out).toContain(
      `<html lang="zh-CN" data-brand="A &amp; B" data-arrow="x > y" data-json='{"k":"v"}' data-raw="plain" disabled data-theme="dark &amp; light" class="app-root">`,
    )
    expect(out).not.toContain('&amp;amp;')
    expect(out).toContain('<head data-arrow="a > b">\n<meta name="first" content="1" />')
    expect(out).toContain('<meta name="description" content="Vue 3 -> Static HTML" />')
    expect(out).not.toContain('old > desc')
    expect(out).not.toContain('desc" />')
  })

  it('ignores HTML comments, <svg><title>, hyphenated data-* attributes, and fake closing tags in rawtext', () => {
    const shell = `<!doctype html>
<html data-lang="zh">
  <head>
    <!-- <title>Commented Title</title> -->
    <!-- </head> -->
    <svg viewBox="0 0 16 16"><title>Logo Icon</title></svg>
    <meta data-name="description" content="keep-hyphenated" />
    <meta name="description" content="a > b" />
    <script>const fakeClose = "</head></body>";</script>
    <script data-type="vue-static">window.__KEEP_DATA_TYPE__ = true;</script>
    <script type="vue-static" src="./entry.vue"></script>
  </head>
  <body>
    <!-- </body> -->
    <!-- <div id="app"></div> -->
    <svg><title>Body SVG Title</title></svg>
    <div data-id="app">Keep sibling</div>
    <div data-cmp='x > y' id="app"><script type="vue-static"></script></div>
  </body>
</html>`

    const out = injectHtmlShell(shell, {
      bodyHtml: '<main>Mounted App</main>',
      lang: 'en',
      title: 'Real Document Title',
      styleHrefs: ['./assets/css/pages/index.css'],
      scriptSrcs: ['./assets/js/pages/index.js'],
      meta: {
        description: 'c > d',
      },
    })

    expect(out).toContain('<html data-lang="zh" lang="en">')
    expect(out).toContain('<!-- <title>Commented Title</title> -->')
    expect(out).toContain('<svg viewBox="0 0 16 16"><title>Logo Icon</title></svg>')
    expect(out).toContain('<svg><title>Body SVG Title</title></svg>')
    expect(out).toContain('<title>Real Document Title</title>')
    expect(out).toContain('<meta data-name="description" content="keep-hyphenated" />')
    expect(out).toContain('<meta name="description" content="c > d" />')
    expect(out).not.toContain('content="a > b"')
    expect(out).toContain(
      '<script data-type="vue-static">window.__KEEP_DATA_TYPE__ = true;</script>',
    )
    expect(out).not.toContain('src="./entry.vue"')
    expect(out).toContain('<div data-id="app">Keep sibling</div>')
    expect(out).toContain(`<div data-cmp='x > y' id="app">\n<main>Mounted App</main>\n</div>`)

    const realHeadClose = out.lastIndexOf('</head>')
    const styleLinkIdx = out.indexOf(
      '<link rel="stylesheet" href="./assets/css/pages/index.css" />',
    )
    const fakeScriptIdx = out.indexOf('const fakeClose = "</head></body>"')
    expect(styleLinkIdx).toBeGreaterThan(fakeScriptIdx)
    expect(styleLinkIdx).toBeLessThan(realHeadClose)

    const realBodyClose = out.lastIndexOf('</body>')
    const modScriptIdx = out.indexOf(
      '<script type="module" src="./assets/js/pages/index.js"></script>',
    )
    expect(modScriptIdx).toBeGreaterThan(out.indexOf('<main>Mounted App</main>'))
    expect(modScriptIdx).toBeLessThan(realBodyClose)
  })

  it('preserves prepend-before-append order on zero-whitespace <head></head><body></body> shells', () => {
    const out = injectHtmlShell('<!doctype html><html><head></head><body></body></html>', {
      bodyHtml: '<main>Content</main>',
      title: 'Compact',
      head: {
        tags: [{ tag: 'meta', attrs: { name: 'first', content: '1' }, position: 'prepend' }],
      },
      body: {
        tags: [
          { tag: 'header', children: 'Top', position: 'prepend' },
          { tag: 'footer', children: 'Bottom', position: 'append' },
        ],
      },
    })

    expect(out.indexOf('<meta name="first" content="1" />')).toBeLessThan(
      out.indexOf('<title>Compact</title>'),
    )
    expect(out.indexOf('<header>Top</header>')).toBeLessThan(out.indexOf('<main>Content</main>'))
    expect(out.indexOf('<main>Content</main>')).toBeLessThan(out.indexOf('<footer>Bottom</footer>'))
  })
})
