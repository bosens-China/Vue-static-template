import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { vueStatic } from '../src/index.js'
import { createSiteLlmsFiles } from '../../../site/src/data/llms.js'
import { assertSiteDistAssetsAndBackticks } from '../../../tests/site/site-dist-assertions.js'
import {
  assertValidStaticLinks,
  createTempTracker,
  listFilesRecursive,
  repoRoot,
} from './helpers.js'

const { createTempDir, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static site/ integration & dev server', () => {
  it('builds site/ in Layout A with unified zero-LuLu Editorial shell, LuLu demos in /lulu/, Shiki, and valid links', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const outDir = createTempDir('vue-static-site-dist-')

    await build({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ files: () => createSiteLlmsFiles(), writeRoutesDts: false })],
    })

    const files = listFilesRecursive(outDir)
    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')
    const stripTags = (html: string) => html.replace(/<[^>]+>/g, '')
    const expectAll = (text: string, tokens: string[]) => {
      for (const token of tokens) expect(text).toContain(token)
    }

    const expectedDocSlugs = [
      'introduction',
      'quick-start',
      'ai',
      'syntax',
      'reactivity',
      'css-and-unocss',
      'layouts-and-routing',
      'vite-build',
      'best-practices',
      'components',
      'troubleshooting',
      'typescript',
      'oxlint',
      'formatting',
      'node-compiler',
      'core-and-browser',
    ]
    const expectedApiSlugs = [
      'sfc-macros',
      'page-macros',
      'dom-and-async',
      'reactivity-core',
      'reactivity-utilities',
      'vite-plugin',
      'routing-and-endpoints',
      'diagnostics-and-cli',
      'markdown',
      'node',
      'core',
    ]

    // Layout A invariant: outside assets/, ONLY .html, .md, favicon.svg, and llms*.txt exist
    const nonHtmlOutsideAssets = files.filter(
      (f) =>
        !f.startsWith('assets/') &&
        !f.endsWith('.html') &&
        !f.endsWith('.md') &&
        f !== 'favicon.svg' &&
        f !== 'llms.txt' &&
        f !== 'llms-full.txt',
    )
    expect(nonHtmlOutsideAssets).toEqual([])
    expectAll(read('llms.txt'), [
      'https://bosens-china.github.io/Vue-static-template/llms-full.txt',
      ...expectedDocSlugs.map(
        (slug) => `https://bosens-china.github.io/Vue-static-template/docs/${slug}.md`,
      ),
      ...expectedApiSlugs.map(
        (slug) => `https://bosens-china.github.io/Vue-static-template/api/${slug}.md`,
      ),
    ])
    expect(read('llms-full.txt').length).toBeGreaterThan(1000)

    const commonCssFiles = files.filter((f) =>
      /^assets\/css\/common(?:-\d+)?-[a-f0-9]+\.css$/.test(f),
    )
    const reactivityVendor = files.find((f) =>
      /^assets\/js\/vendor\/reactivity-[\w-]+\.js$/.test(f),
    )
    expect(commonCssFiles.length).toBeGreaterThanOrEqual(1)
    expect(Boolean(reactivityVendor)).toBe(true)
    expect(files.some((f) => f.startsWith('assets/css/components/'))).toBe(false)
    expect(files.some((f) => /^assets\/css\/(?:uno|transitions)-/.test(f))).toBe(false)

    const requiredAssets = [
      'index.html',
      '404.html',
      'favicon.svg',
      'playground/index.html',
      'lulu/index.html',
      'hooks/overview.html',
      'assets/js/pages/playground/index.js',
      'assets/js/components/demo-block.js',
      'assets/js/components/editorial-layout.js',
      'assets/js/components/editorial-search.js',
      'assets/js/components/quick-start-counter-demo.js',
      'assets/js/components/syntax-directives-demo.js',
      'assets/command-index-zh.json',
      'assets/command-index-en.json',
    ]
    for (const asset of requiredAssets) expect(files).toContain(asset)
    expect(files).not.toContain('assets/search-index.json')
    expect(files).not.toContain('assets/command-index.json')
    for (const dead of [
      'site-shell',
      'section-layout',
      'site-search',
      'theme-toggle',
      'counter',
      'ui-primitives-demo',
      'ui-native-overlay-demo',
      'ui-interactive-demo',
    ]) {
      expect(files).not.toContain(`assets/js/components/${dead}.js`)
    }

    for (const slug of expectedDocSlugs) {
      expect(files).toContain(`docs/${slug}.html`)
      expect(files).toContain(`docs/${slug}.md`)
      const html = read(`docs/${slug}.html`)
      expect(html.match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
      expect(html).not.toContain('<!--[-->')
      expect(html).not.toMatch(/\bclass="[^"]*\blu-/)
    }

    expect(files).toContain('api/index.html')
    expectAll(read('api/index.html'), ['API 索引', 'defineProps', 'vueStatic', 'compileFile'])

    for (const slug of expectedApiSlugs) {
      expect(files).toContain(`api/${slug}.html`)
      expect(files).toContain(`api/${slug}.md`)
      const html = read(`api/${slug}.html`)
      expect(html.match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
      expect(html).not.toContain('<!--[-->')
      expect(html).not.toMatch(/\bclass="[^"]*\blu-/)
    }

    const homeHtml = read('index.html')
    expectAll(homeHtml, ['<script type="speculationrules">', 'data-site-brand="portal"'])
    expect(homeHtml).not.toMatch(/\bclass="[^"]*\blu-/)
    expect(homeHtml).not.toContain('compiler-sfc')
    expect(homeHtml).not.toContain('codemirror')

    const playgroundHtml = read('playground/index.html')
    expect(playgroundHtml).not.toContain('<textarea')
    expectAll(playgroundHtml, [
      'data-ref="editorHost"',
      'pg-grid',
      '<iframe',
      'sandbox="allow-scripts"',
    ])
    expect(playgroundHtml).not.toMatch(/\bclass="[^"]*\blu-/)

    const playgroundJs = read('assets/js/pages/playground/index.js')
    expectAll(playgroundJs, [
      '../../vendor/',
      'compileSfcBrowser',
      'VueStaticCompileError',
      'mountPlaygroundWorkspace',
      'renderDistTree',
    ])
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const vendorJsFiles = files.filter(
      (f) => f.startsWith('assets/js/vendor/') && f.endsWith('.js'),
    )
    expect(vendorJsFiles.length).toBeGreaterThan(0)
    expect(vendorJsFiles.some((f) => f.includes('vite-plugin-vue-static'))).toBe(false)
    for (const vf of vendorJsFiles) {
      const code = read(vf)
      expect(code, `Leak in ${vf}`).not.toMatch(
        /\b(?:from|import)\s*['"](?:node:|vite-plugin-vue-static['"])/,
      )
      expect(code, `Reverse import in ${vf}`).not.toMatch(
        /\b(?:from|import)\s*['"](?:\.\.\/)+(?:pages|components|composables)\//,
      )
    }

    expectAll(read('docs/introduction.html'), ['class="doc-inline-code"'])
    expect(read('docs/introduction.html')).not.toContain('**')
    expect(read('docs/best-practices.html')).not.toContain('**')
    expectAll(read('docs/quick-start.html'), ['class="shiki'])
    expectAll(read('docs/node-compiler.html'), ['@vue-static-template/node', 'compileFile'])
    expectAll(stripTags(read('docs/ai.html')), [
      'npx skills add bosens-China/Vue-static-template',
      'llms.txt',
    ])
    expectAll(read('docs/core-and-browser.html'), ['@vue-static-template/core', 'CompilerRuntime'])
    expectAll(read('api/node.html'), [
      '@vue-static-template/node',
      'createCompiler',
      'createNodeResolver',
      'injectHtmlShell',
    ])
    expectAll(read('api/core.html'), ['compileSfcBrowser', 'CompilerRuntime'])

    // LuLu demos remain authentic inside /lulu/*
    expectAll(read('lulu/lu-button.html'), ['lu-button', 'data-site-brand="lulu"'])

    for (const indexFile of ['assets/command-index-zh.json', 'assets/command-index-en.json']) {
      const commandIndex = JSON.parse(read(indexFile)) as Array<{ id: string }>
      expect(commandIndex.length).toBeGreaterThan(20)
      if (indexFile.endsWith('-zh.json')) {
        for (const entry of commandIndex) {
          const [filePart, hashPart] = entry.id.split('#')
          expect(files, `Invalid command path ${entry.id}`).toContain(filePart)
          if (hashPart) expect(read(filePart!)).toContain(`id="${hashPart}"`)
        }
      }
    }

    expect(files.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)
    assertValidStaticLinks(files, read)
    assertSiteDistAssetsAndBackticks(outDir, files, read)
  }, 60_000)

  it('serves multi-page & batch routes and resolves Layout A virtual modules in dev server mode', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const server = await createServer({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ writeRoutesDts: false })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf-8')
      const stripTags = (html: string) => html.replace(/<[^>]+>/g, '')

      const homeHtml = await server.transformIndexHtml('/', rawHtml)
      expect(homeHtml).toContain('/__vue-static/assets/css/transitions.css')
      expect(homeHtml).toContain('/__vue-static/assets/js/pages/index.js')

      expect(await server.transformIndexHtml('/docs/quick-start', rawHtml)).toContain(
        'class="shiki',
      )
      expect(await server.transformIndexHtml('/docs/reactivity', rawHtml)).toContain(
        'class="doc-inline-code"',
      )
      expect(stripTags(await server.transformIndexHtml('/docs/oxlint', rawHtml))).toContain(
        '.oxlintrc.json',
      )
      expect(stripTags(await server.transformIndexHtml('/docs/ai', rawHtml))).toContain(
        'npx skills add bosens-China/Vue-static-template',
      )
      expect(await server.transformIndexHtml('/docs/node-compiler', rawHtml)).toContain(
        '@vue-static-template/node',
      )
      expect(await server.transformIndexHtml('/api/core', rawHtml)).toContain(
        'compilePage(options)',
      )
      expect(await server.transformIndexHtml('/api/node', rawHtml)).toContain('injectHtmlShell')
      expect(await server.transformIndexHtml('/playground/', rawHtml)).toContain(
        '/__vue-static/assets/js/pages/playground/index.js',
      )

      const js = '/__vue-static/assets/js'
      const moduleChecks: Array<[string, RegExp | string]> = [
        [`${js}/pages/index.js`, 'handleCopyCli'],
        [`${js}/pages/playground/index.js`, 'compileSfcBrowser'],
        [`${js}/vendor/@vue-static-template/core/browser.js`, /export \* from ".*browser\.js/],
        [`${js}/components/editorial-search.js`, 'EditorialSearch'],
        [`${js}/components/editorial-layout.js`, 'handleToggleTheme'],
      ]
      for (const [modUrl, expectedToken] of moduleChecks) {
        const mod = await server.transformRequest(modUrl)
        expect(mod?.code).toMatch(expectedToken)
      }
    } finally {
      await server.close()
    }
  }, 30_000)
})
