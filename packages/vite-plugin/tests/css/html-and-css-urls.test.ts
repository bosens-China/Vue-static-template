import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { rewriteCssUrlsInValue } from '../../src/assets/helpers/css-urls.js'
import { applyPageMeta, injectIntoHtmlShell, stripVueStaticScript } from '../../src/html.js'
import vueStatic from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(cleanup)

describe('htmlparser2 HTML shell manipulation and PostCSS CSS url() rewriting', () => {
  it('escapes injected href/src quotes, ignores comments and <svg><title>, avoids data-* false matches, and handles > inside attributes', () => {
    const trickyShell = [
      '<!doctype html>',
      '<html data-lang="fr" data-expr="2 > 1">',
      '  <head>',
      '    <!-- <title>Commented Title</title> -->',
      '    <!-- <meta name="description" content="commented" /> -->',
      '    <!-- <link rel="icon" href="/commented.svg" /> -->',
      '    <!-- </head> -->',
      '    <meta data-name="description" content="keep-data-name" />',
      '    <meta name="description" content="a > b" />',
      `    <link rel="icon" data-href="/keep-data-href" title="x > y" href='/favicon.svg' />`,
      '    <script data-type="vue-static">window.__keepDataType = true</script>',
      '    <script type="vue-static" src="/src/dev-entry.ts"></script>',
      '  </head>',
      '  <body>',
      '    <!-- </body> -->',
      '    <!-- <script type="vue-static">commented</script> -->',
      '    <svg><title>SVG Icon Label</title></svg>',
      '    <div data-id="app">Keep sibling</div>',
      '    <div id="app" data-tip="a > b">   </div>',
      '  </body>',
      '</html>',
    ].join('\n')

    const stripped = stripVueStaticScript(trickyShell)
    expect(stripped).toContain('window.__keepDataType = true')
    expect(stripped).toContain('<!-- <script type="vue-static">commented</script> -->')
    expect(stripped).not.toContain('/src/dev-entry.ts')

    const out = injectIntoHtmlShell(trickyShell, {
      bodyHtml: '<main class="page">Hello</main>',
      styleHrefs: [`./assets/css/a"b'c&d.css`],
      modulePreloadHrefs: [`./assets/js/components/x"y'z.js`],
      scriptSrcs: [`./assets/js/pages/p"q'r.js`],
      meta: {
        lang: 'zh-CN',
        title: 'Real Doc Title',
        description: 'Updated > Desc',
      },
      resolveHeadHref: (asset) => `../${asset}`,
    })

    // Hyphenated data-* attributes stay untouched; real attributes updated cleanly
    expect(out).toContain('<html data-lang="fr" data-expr="2 > 1" lang="zh-CN">')
    expect(out).toContain('<meta data-name="description" content="keep-data-name" />')
    expect(out).toContain('<meta name="description" content="Updated &gt; Desc" />')
    expect(out).not.toContain('content="a > b"')
    expect(out).toContain('data-href="/keep-data-href"')
    expect(out).toContain(`href='../favicon.svg'`)
    expect(out).toContain('<!-- <link rel="icon" href="/commented.svg" /> -->')

    // SVG <title> and commented <title> stay untouched; real <title> inserted before real </head>
    expect(out).toContain('<!-- <title>Commented Title</title> -->')
    expect(out).toContain('<svg><title>SVG Icon Label</title></svg>')
    expect(out).toContain('  <title>Real Doc Title</title>\n')
    expect(out.indexOf('<title>Real Doc Title</title>')).toBeGreaterThan(
      out.indexOf('<!-- </head> -->'),
    )
    expect(out.indexOf('<title>Real Doc Title</title>')).toBeLessThan(out.lastIndexOf('</head>'))

    // Both " and ' escaped on injected <link href> and <script src>
    expect(out).toContain('<link rel="stylesheet" href="./assets/css/a&quot;b&#39;c&amp;d.css" />')
    expect(out).toContain(
      '<link rel="modulepreload" href="./assets/js/components/x&quot;y&#39;z.js" />',
    )
    expect(out).toContain(
      '<script type="module" src="./assets/js/pages/p&quot;q&#39;r.js"></script>',
    )

    // data-id="app" untouched; real empty <div id="app" data-tip="a > b"> populated; script before real </body>
    expect(out).toContain('<div data-id="app">Keep sibling</div>')
    expect(out).toContain(
      '<div id="app" data-tip="a > b">\n<main class="page">Hello</main>\n</div>',
    )
    expect(out.indexOf('<script type="module"')).toBeGreaterThan(out.indexOf('<!-- </body> -->'))
    expect(out.indexOf('<script type="module"')).toBeLessThan(out.lastIndexOf('</body>'))

    // applyPageMeta replaces an existing real <title> without touching <svg><title> or outlet comments
    const withTitle = `<head><title>Old</title></head><body><svg><title>Icon</title></svg><!-- vue-static-outlet --></body>`
    const metaApplied = applyPageMeta(withTitle, { title: 'New' })
    expect(metaApplied).toContain('<head><title>New</title></head>')
    expect(metaApplied).toContain('<svg><title>Icon</title></svg>')
    expect(metaApplied).toContain('<!-- vue-static-outlet -->')

    // <div id="app"><script type="vue-static" ...></script></div> mounts bodyHtml inside #app without leaving empty div
    const appWithVueStatic = `<!doctype html><html><head><title>App</title></head><body><div id="app">\n  <script type="vue-static" src="/src/main.ts"></script>\n</div></body></html>`
    const mountedInApp = injectIntoHtmlShell(appWithVueStatic, {
      bodyHtml: '<section>Mounted Inside App</section>',
      styleHrefs: [],
      scriptSrcs: ['./assets/js/pages/index.js'],
    })
    expect(mountedInApp).not.toContain('vue-static')
    expect(mountedInApp).toContain('<div id="app">\n<section>Mounted Inside App</section>\n</div>')
    expect(mountedInApp).not.toMatch(/<div id="app">\s*<\/div>/)

    // <title> & <meta> inside <body>/<template>, and outlet/#app inside <head>/<template>, are ignored
    const templateAndBodyMetaShell = [
      '<!doctype html><html>',
      '<head><!-- vue-static-outlet --><div id="app"></div><template><title>HeadTpl</title></template></head>',
      '<body>',
      '  <template><title>Card</title><meta name="description" content="tpl" /><div id="app"></div><!-- vue-static-outlet --></template>',
      '  <meta name="description" content="body-meta" />',
      '  <div id="app"></div>',
      '</body></html>',
    ].join('\n')
    const scopedOut = injectIntoHtmlShell(templateAndBodyMetaShell, {
      bodyHtml: '<article>Real Body</article>',
      styleHrefs: [],
      scriptSrcs: [],
      meta: { title: 'Real Head Title', description: 'Real Head Desc' },
    })
    expect(scopedOut).toContain('  <title>Real Head Title</title>\n')
    expect(scopedOut).toContain('<meta name="description" content="Real Head Desc" />')
    expect(scopedOut).toContain(
      '<template><title>Card</title><meta name="description" content="tpl" /><div id="app"></div><!-- vue-static-outlet --></template>',
    )
    expect(scopedOut).toContain('<meta name="description" content="body-meta" />')
    expect(scopedOut).toContain('  <div id="app">\n<article>Real Body</article>\n</div>')
  })

  it('preserves #fragment / ?url / ?inline on < 4 KB SVGs, resolves @/ aliases, ignores CSS comments/strings, and supports external postcss.config.* with subdirectory @import', async () => {
    const tinySpriteSvg =
      '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="arrow" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></symbol></svg>'
    const tinyIconSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle r="4"/></svg>'
    const largePng = new Uint8Array(5000)
    largePng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const fontBytes = new Uint8Array(5000)
    fontBytes.set([0x77, 0x4f, 0x46, 0x32])

    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>CSS URLs</title></head><body></body></html>`,
      'postcss.config.mjs': `export default {
  plugins: [
    {
      postcssPlugin: 'external-marker-plugin',
      Once(root) {
        root.walkRules('.prose-box', (rule) => {
          rule.append({ prop: '--from-external-postcss', value: '1' })
        })
      },
    },
  ],
}\n`,
      'src/assets/icons.svg': tinySpriteSvg,
      'src/assets/tiny.svg': tinyIconSvg,
      'src/assets/bg.png': largePng,
      'src/assets/hero.png': largePng,
      'src/styles/prose.css': [
        `@import './sub/fonts.css';`,
        `.prose-box {`,
        `  /* url('./does-not-exist.png') */`,
        `  content: "url('./not-an-asset.png')";`,
        `  background-image: url('@/assets/bg.png');`,
        `  mask-image: url('./../assets/icons.svg#arrow');`,
        `}`,
        `.forced-url { background: URL('../assets/tiny.svg?url'); }`,
        `.forced-inline { background: url('../assets/hero.png?inline'); }`,
        `.auto-inline { background: url('../assets/tiny.svg'); }`,
      ].join('\n'),
      'src/styles/sub/fonts.css': `@font-face { font-family: 'SubDemo'; src: url('./demo.woff2') format('woff2'); }\n`,
      'src/styles/sub/demo.woff2': fontBytes,
      'src/pages/index.vue': `<script setup lang="ts">
import '@/styles/prose.css'
</script>
<template><main class="prose-box">CSS Test</main></template>
`,
    })

    const outDir = createTempDir('vst-css-postcss-ext-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      build: { outDir, emptyOutDir: true, cssMinify: false },
      plugins: [vueStatic({ navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    const emittedIcons = files.find((f) => /^assets\/images\/icons-[0-9a-f]{8}\.svg$/.test(f))
    const emittedTiny = files.find((f) => /^assets\/images\/tiny-[0-9a-f]{8}\.svg$/.test(f))
    const emittedBg = files.find((f) => /^assets\/images\/bg-[0-9a-f]{8}\.png$/.test(f))
    const emittedFont = files.find((f) => /^assets\/fonts\/demo-[0-9a-f]{8}\.woff2$/.test(f))
    expect(emittedIcons).toBeDefined()
    expect(emittedTiny).toBeDefined()
    expect(emittedBg).toBeDefined()
    expect(emittedFont).toBeDefined()
    expect(files.some((f) => f.includes('hero-'))).toBe(false)

    const indexCss = files.find((f) => /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f))!
    expect(indexCss).toBeDefined()
    const css = read(outDir, indexCss)
    // External postcss.config.mjs plugin executed AND sub/fonts.css url('./demo.woff2') resolved relative to sub/
    expect(css).toContain('--from-external-postcss: 1')
    expect(css).toContain(`../../${emittedFont!.replace(/^assets\//, '')}`)
    // @/ alias resolved
    expect(css).toContain(`../../${emittedBg!.replace(/^assets\//, '')}`)
    // < 4 KB SVG sprite preserved #arrow as file URL instead of stripping #arrow via base64 inline
    expect(css).toContain(`../../${emittedIcons!.replace(/^assets\//, '')}#arrow`)
    // < 4 KB SVG with ?url emitted as file URL; > 4 KB PNG with ?inline emitted as base64; plain < 4 KB SVG auto-inlined
    expect(css).toMatch(
      new RegExp(`\\.forced-url\\s*\\{[^}]*\\.\\./\\.\\./${emittedTiny!.replace(/^assets\//, '')}`),
    )
    expect(css).toMatch(/\.forced-inline\s*\{[^}]*data:image\/png;base64,/)
    expect(css).toMatch(/\.auto-inline\s*\{[^}]*data:image\/svg\+xml;base64,/)
    // String literal content: "url('./not-an-asset.png')" untouched
    expect(css).toContain(`"url('./not-an-asset.png')"`)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    // Also verify vite dev mode CSS serving with external postcss.config.mjs + @/ alias + #arrow
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })
    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const origin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
      expect((await fetch(`${origin}/`)).status).toBe(200)
      const devCss = await (
        await fetch(`${origin}/__vue-static/assets/css/shared/prose.css`)
      ).text()
      expect(devCss).toContain('--from-external-postcss: 1')
      expect(devCss).toContain('/src/styles/sub/demo.woff2')
      expect(devCss).toContain('/src/assets/bg.png')
      expect(devCss).toContain('/src/assets/icons.svg#arrow')
      expect(devCss).toContain('data:image/png;base64,')
    } finally {
      await server.close()
    }

    // Unit check: custom-url(...) function names are not rewritten
    const untouched = rewriteCssUrlsInValue('background: my-url("./bg.png")', '/a/b.css', {
      outputFileName: 'assets/css/pages/index.css',
      fallbackSourceFile: '/a/b.css',
      isDev: true,
      resolveAssetUrl: () => '/rewritten.png',
    })
    expect(untouched).toBe('background: my-url("./bg.png")')
  }, 30_000)

  it('detects ancestor monorepo postcss.config.* for subdirectory @import url() and guards 404 post-middleware with isWithinDevBase', async () => {
    const fontBytes = new Uint8Array(5000)
    fontBytes.set([0x77, 0x4f, 0x46, 0x32])
    const monorepoRoot = createTempProject({
      'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
      'postcss.config.mjs': `export default {
  plugins: [
    {
      postcssPlugin: 'ancestor-postcss-marker',
      Once(root) {
        root.walkRules('.mono-box', (rule) => {
          rule.append({ prop: '--from-ancestor-postcss', value: '1' })
        })
      },
    },
  ],
}\n`,
      'packages/app/package.json': '{"name":"mono-app","private":true}\n',
      'packages/app/index.html': `<!doctype html><html><head><title>Mono</title></head><body></body></html>`,
      'packages/app/src/styles/main.css': `@import './sub/fonts.css';\n.mono-box { color: #111; }\n`,
      'packages/app/src/styles/sub/fonts.css': `@font-face { font-family: 'MonoFont'; src: url('./demo.woff2') format('woff2'); }\n`,
      'packages/app/src/pages/index.vue': `<script setup lang="ts">
import '@/styles/main.css'
</script>
<template><main class="mono-box">Monorepo App</main></template>`,
      'packages/app/src/pages/404.vue': `<template><main>Sub 404 Page</main></template>`,
    })
    const appRoot = path.join(monorepoRoot, 'packages/app')
    fs.writeFileSync(path.join(appRoot, 'src/styles/sub/demo.woff2'), fontBytes)

    const outDir = createTempDir('vst-mono-postcss-')
    await build({
      root: appRoot,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(appRoot, 'src') } },
      build: { outDir, emptyOutDir: true, cssMinify: false },
      plugins: [vueStatic({ navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    const emittedFont = files.find((f) => /^assets\/fonts\/demo-[0-9a-f]{8}\.woff2$/.test(f))
    expect(emittedFont).toBeDefined()
    const indexCss = files.find((f) => /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f))!
    expect(indexCss).toBeDefined()
    const css = read(outDir, indexCss)
    expect(css).toContain('--from-ancestor-postcss: 1')
    expect(css).toContain(`../../${emittedFont!.replace(/^assets\//, '')}`)

    // Verify 404 post-middleware respects base: '/sub/' (requests outside /sub/ pass through next())
    const http = await import('node:http')
    const server = await createServer({
      root: appRoot,
      base: '/sub/',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(appRoot, 'src') } },
      plugins: [
        vueStatic({ navigation: false }),
        {
          name: 'other-app-middleware',
          configureServer(srv) {
            return () => {
              srv.middlewares.use((req, res, next) => {
                if ((req.originalUrl ?? req.url ?? '').startsWith('/other-app/')) {
                  res.statusCode = 418
                  res.end('outside-base-passthrough')
                  return
                }
                next()
              })
            }
          },
        },
      ],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true, hmr: false },
    })
    const httpServer = http.createServer(server.middlewares)
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
    try {
      const addr = httpServer.address()
      const origin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`

      const inBase404 = await fetch(`${origin}/sub/missing-route`)
      expect(inBase404.status).toBe(404)
      expect(await inBase404.text()).toContain('Sub 404 Page')

      const outOfBase = await fetch(`${origin}/other-app/page`)
      expect(outOfBase.status).toBe(418)
      expect(await outOfBase.text()).toBe('outside-base-passthrough')
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()))
      await server.close()
    }
  }, 30_000)
})
