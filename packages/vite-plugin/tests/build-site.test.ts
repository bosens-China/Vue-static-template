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
  it('builds site/ in Layout A with @vue-static-template/lulu, deduplicated CSS, 0 B static components, Shiki, and valid links + imports', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const outDir = createTempDir('vue-static-site-dist-')

    await build({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ files: () => createSiteLlmsFiles() })],
    })

    const files = listFilesRecursive(outDir)
    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')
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

    // Layout A invariant: outside assets/, ONLY .html, favicon.svg, and staticFiles (llms*.txt / *.md) exist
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

    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    const lodashVendor = files.find((f) => /^assets\/js\/vendor\/lodash-es-[\w-]+\.js$/.test(f))
    const reactivityVendor = files.find((f) =>
      /^assets\/js\/vendor\/reactivity-[\w-]+\.js$/.test(f),
    )
    expect([commonFile, lodashVendor, reactivityVendor].every(Boolean)).toBe(true)
    expect(files.some((f) => f.startsWith('assets/css/components/'))).toBe(false)
    expect(files.some((f) => /^assets\/css\/(?:uno|transitions)-/.test(f))).toBe(false)

    const requiredAssets = [
      'index.html',
      '404.html',
      'favicon.svg',
      'playground/index.html',
      'assets/css/pages/docs-slug.css',
      'assets/js/pages/docs-slug.js',
      'assets/js/pages/playground/index.js',
      'assets/js/components/demo-block.js',
      'assets/js/components/lu-demo-block.js',
      'assets/js/components/lu-code-block.js',
      'assets/js/components/lu-command.js',
      'assets/js/components/lu-toc.js',
      'assets/js/components/lu-drawer.js',
      'assets/js/components/lu-back-top.js',
      'assets/js/components/lu-dialog.js',
      'assets/js/components/lu-popover.js',
      'assets/js/components/lu-switch.js',
      'assets/js/components/lu-tab.js',
      'assets/js/components/lu-segmented.js',
      'assets/js/components/quick-start-counter-demo.js',
      'assets/js/components/syntax-directives-demo.js',
      'assets/js/components/ui-interactive-demo.js',
      'assets/js/components/site-search.js',
      'assets/js/components/theme-toggle.js',
      'assets/js/components/counter.js',
      'assets/command-index.json',
    ]
    for (const asset of requiredAssets) expect(files).toContain(asset)
    expect(files).not.toContain('assets/search-index.json')
    for (const extHelper of ['toc.js', 'command.js', 'light-tip.js', 'clipboard.js']) {
      expect(files).not.toContain(`assets/js/utils/${extHelper}`)
    }

    const omittedJs = [
      'ui-primitives-demo',
      'lu-container',
      'lu-grid',
      'lu-card',
      'lu-menu',
      'lu-pager',
      'lu-steps',
      'lu-compare',
      'lu-divider',
      'lu-space',
      'lu-tag',
      'lu-badge',
      'lu-empty',
      'lu-collapse',
      'lu-icon',
      'lu-layout',
      'lu-scrollbar',
    ]
    for (const name of omittedJs) expect(files).not.toContain(`assets/js/components/${name}.js`)

    // Pure docs pages without code blocks share docs-slug.js
    expect(files).not.toContain('assets/js/pages/docs/introduction.js')

    for (const slug of expectedDocSlugs) {
      expect(files).toContain(`docs/${slug}.html`)
      expect(files).toContain(`docs/${slug}.md`)
      const html = read(`docs/${slug}.html`)
      const expectedJs =
        slug === 'introduction' || slug === 'troubleshooting'
          ? '../assets/js/pages/docs-slug.js'
          : `../assets/js/pages/docs/${slug}.js`
      expectAll(html, [`../${commonFile}`, expectedJs])
      expect(html.match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
      expect(html).not.toContain('<!--[-->')
    }

    expect(files).toContain('api/index.html')
    expectAll(read('api/index.html'), ['API 索引', 'defineProps', 'vueStatic', 'compileFile'])

    for (const slug of expectedApiSlugs) {
      expect(files).toContain(`api/${slug}.html`)
      expect(files).toContain(`api/${slug}.md`)
      const html = read(`api/${slug}.html`)
      expectAll(html, [`../${commonFile}`, `../assets/js/pages/api/${slug}.js`])
      expect(html.match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
      expect(html).not.toContain('<!--[-->')
    }

    const homeHtml = read('index.html')
    expectAll(homeHtml, [
      '<script type="speculationrules">',
      'lu-container',
      'lu-grid',
      'lu-card',
      'lu-menu',
      'class="shiki',
      '--shiki-light:',
      '--shiki-dark:',
      'data-prerender="eager"',
    ])
    expect(homeHtml).not.toContain('compiler-sfc')
    expect(homeHtml).not.toContain('codemirror')
    expect(read('assets/js/components/layout.js')).toContain('{ rootPrefix }')
    expect(files).not.toContain('assets/js/components/layout-2.js')
    expect(homeHtml).not.toMatch(/href="[^"]*playground\/index\.html"[^>]*data-prerender="eager"/)

    const playgroundHtml = read('playground/index.html')
    expect(playgroundHtml).not.toContain('<textarea')
    expectAll(playgroundHtml, [
      'data-ref="editorHost"',
      'pg-grid',
      '<iframe',
      'sandbox="allow-scripts"',
    ])

    const playgroundJs = read('assets/js/pages/playground/index.js')
    expectAll(playgroundJs, [
      '../../vendor/',
      'compileSfcBrowser',
      'VueStaticCompileError',
      'mountPlaygroundWorkspace',
      'renderDistTree',
    ])
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)
    expect(playgroundJs).toContain('unref(activeTab) === "dist"')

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
    expect(read('assets/js/utils/editor.js')).not.toMatch(/from\s+['"]\.\.\/pages\//)

    const demoBlockJs = read('assets/js/components/demo-block.js')
    expectAll(demoBlockJs, ['selectVue', 'selectDist', 'handleTreeClick', 'lu-demo-block.js'])
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const sharedDocJs = read('assets/js/pages/docs-slug.js')
    expectAll(sharedDocJs, [
      '../components/docs-layout.js',
      '../components/layout.js',
      '../components/lu-toc.js',
    ])
    expect(sharedDocJs).not.toContain('demo-block.js')

    const quickStartDocJs = read('assets/js/pages/docs/quick-start.js')
    expectAll(quickStartDocJs, [
      '../../components/demo-block.js',
      '../../components/quick-start-counter-demo.js',
      '../../components/lu-toc.js',
      '../../components/lu-code-block.js',
    ])
    expect(quickStartDocJs).not.toContain('syntax-directives-demo.js')

    // Demos start collapsed by default and docs render build-time inline code tags without raw **
    expectAll(read('docs/introduction.html'), ['data-prerender="eager"', 'class="doc-inline-code"'])
    expect(read('docs/introduction.html')).not.toMatch(/assets\/js\/vendor\/[^"]*compiler-sfc/)
    expect(read('docs/introduction.html')).not.toMatch(/assets\/js\/vendor\/[^"]*codemirror/)
    expect(read('docs/introduction.html')).not.toContain('**')
    expect(read('docs/best-practices.html')).not.toContain('**')
    expectAll(read('docs/quick-start.html'), ['class="shiki', 'style="display: none"'])
    expectAll(read('docs/node-compiler.html'), ['@vue-static-template/node', 'compileFile'])
    expectAll(read('docs/node-compiler.md'), ['@vue-static-template/node', 'compileFile'])
    expectAll(read('docs/ai.html'), ['npx skills add bosens-China/Vue-static-template', 'llms.txt'])
    expectAll(read('docs/ai.md'), ['npx skills add bosens-China/Vue-static-template'])
    expectAll(read('docs/core-and-browser.html'), ['@vue-static-template/core', 'CompilerRuntime'])
    expectAll(read('docs/core-and-browser.md'), ['@vue-static-template/core', 'CompilerRuntime'])

    const commandIndex = JSON.parse(read('assets/command-index.json')) as Array<{ id: string }>
    expect(commandIndex.length).toBeGreaterThan(20)
    for (const entry of commandIndex) {
      const [filePart, hashPart] = entry.id.split('#')
      expect(files, `Invalid command path ${entry.id}`).toContain(filePart)
      if (hashPart) expect(read(filePart!)).toContain(`id="${hashPart}"`)
    }

    const apiNodeTokens = [
      '@vue-static-template/node',
      'createCompiler',
      'createNodeResolver',
      'injectHtmlShell',
    ]
    expectAll(read('api/node.html'), apiNodeTokens)
    expectAll(read('api/node.md'), ['@vue-static-template/node', 'injectHtmlShell'])

    const componentsDocHtml = read('docs/components.html')
    expectAll(componentsDocHtml, [
      'popover="auto"',
      '<dialog',
      'role="switch"',
      '<details',
      ...[
        'demo-block.js',
        'lu-toc.js',
        'ui-interactive-demo.js',
        'lu-dialog.js',
        'lu-switch.js',
        'docs-layout.js',
        'layout.js',
        'theme-toggle.js',
      ].map((dep) => `<link rel="modulepreload" href="../assets/js/components/${dep}" />`),
    ])
    expect(componentsDocHtml).toMatch(
      /<link rel="modulepreload" href="\.\.\/assets\/js\/components\/lu-tab(?:-\d+)?\.js" \/>/,
    )
    expect(componentsDocHtml).not.toContain(
      'rel="modulepreload" href="../assets/js/pages/docs/components.js"',
    )

    const apiCoreHtml = read('api/core.html')
    expectAll(apiCoreHtml, [
      'compileSfcBrowser',
      'CompilerRuntime',
      ...['api-layout.js', 'layout.js', 'lu-toc.js', 'theme-toggle.js'].map(
        (dep) => `<link rel="modulepreload" href="../assets/js/components/${dep}" />`,
      ),
    ])
    expect(apiCoreHtml).not.toContain('rel="modulepreload" href="../assets/js/pages/api/core.js"')

    const commonCss = read(commonFile!)
    expectAll(commonCss, ['--ui-blue', '--ui-page-bg', '.lu-button', '@view-transition'])
    expect(commonCss).not.toContain('.i-lucide-sun')

    expect(read(lodashVendor!)).toContain('debounce')
    expect(files.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)

    assertValidStaticLinks(files, read)
    assertSiteDistAssetsAndBackticks(outDir, files, read)
  }, 30_000)

  it('serves multi-page & batch routes and resolves Layout A virtual modules in dev server mode', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const server = await createServer({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf-8')

      const homeHtml = await server.transformIndexHtml('/', rawHtml)
      expect(homeHtml).toContain('/__vue-static/assets/css/transitions.css')
      expect(homeHtml).toContain('/__vue-static/assets/js/pages/index.js')

      expect(await server.transformIndexHtml('/docs/quick-start', rawHtml)).toContain(
        'class="shiki',
      )
      expect(await server.transformIndexHtml('/docs/reactivity', rawHtml)).toContain(
        'class="doc-inline-code"',
      )
      expect(await server.transformIndexHtml('/docs/oxlint', rawHtml)).toContain('.oxlintrc.json')
      expect(await server.transformIndexHtml('/docs/ai', rawHtml)).toContain(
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
        [`${js}/pages/index.js`, 'initCounter'],
        [`${js}/pages/playground/index.js`, 'compileSfcBrowser'],
        [`${js}/vendor/@vue-static-template/core/browser.js`, /export \* from ".*browser\.js/],
        [`${js}/components/site-search.js`, 'initSiteSearch'],
        [`${js}/components/counter.js`, 'initCounter'],
        [`${js}/components/lu-toc.js`, 'initLuToc'],
        [`${js}/vendor/lodash-es.js`, /export \* from ".*lodash-es/],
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
