import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { vueStatic } from '../src/index.js'
import { createSiteLlmsFiles } from '../../../site/src/data/llms.js'
import { createTempTracker, listFilesRecursive, repoRoot } from './helpers.js'

const { createTempDir, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static site/ integration & dev server', () => {
  it('builds site/ in Layout A with deduplicated batch JS/CSS, on-demand data-v-*, Shiki, and valid links + imports', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const outDir = createTempDir('vue-static-site-dist-')

    await build({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [
        UnoCSS({ configFile: path.join(siteRoot, 'uno.config.ts') }),
        vueStatic({ files: () => createSiteLlmsFiles() }),
      ],
    })

    const files = listFilesRecursive(outDir)
    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')
    const expectAll = (text: string, tokens: string[]) => {
      for (const token of tokens) expect(text).toContain(token)
    }

    const expectedDocSlugs = [
      'introduction',
      'quick-start',
      'syntax',
      'reactivity',
      'layouts-and-routing',
      'vite-and-unocss',
      'best-practices',
      'components',
      'engineering-and-ai',
      'node-compiler',
      'core-and-browser',
    ]
    const expectedApiSlugs = ['vite-plugin', 'node', 'core', 'macros']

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

    const unoFile = files.find((f) => /^assets\/css\/uno-[a-f0-9]+\.css$/.test(f))
    const transFile = files.find((f) => /^assets\/css\/transitions-[a-f0-9]+\.css$/.test(f))
    const lodashVendor = files.find((f) => /^assets\/js\/vendor\/lodash-es-[\w-]+\.js$/.test(f))
    expect(unoFile).toBeDefined()
    expect(transFile).toBeDefined()
    expect(lodashVendor).toBeDefined()

    const requiredAssets = [
      'index.html',
      '404.html',
      'favicon.svg',
      'playground/index.html',
      'assets/css/components/docs-slug.css',
      'assets/css/components/api-slug.css',
      'assets/css/components/page-toc.css',
      'assets/js/pages/docs-slug.js',
      'assets/js/pages/api-slug.js',
      'assets/js/pages/playground/index.js',
      'assets/js/components/demo-block.js',
      'assets/js/components/page-toc.js',
      'assets/js/components/quick-start-counter-demo.js',
      'assets/js/components/syntax-directives-demo.js',
      'assets/js/components/ui-interactive-demo.js',
      'assets/js/components/theme-toggle.js',
      'assets/js/components/ui-dialog.js',
      'assets/js/components/ui-tabs.js',
      'assets/js/components/ui-switch.js',
      'assets/js/components/counter.js',
    ]
    for (const asset of requiredAssets) expect(files).toContain(asset)

    const omittedJs = [
      'ui-primitives-demo',
      'ui-native-overlay-demo',
      'feature-card',
      'ui-button',
      'ui-badge',
      'ui-card',
      'ui-alert',
      'ui-accordion',
      'ui-popover',
    ]
    for (const name of omittedJs) expect(files).not.toContain(`assets/js/components/${name}.js`)

    // Deduplicated batch entry JS: uniform api/*.html -> api-slug.js; 8 demo-free docs/*.html -> docs-slug.js
    expect(files.filter((f) => f.startsWith('assets/js/pages/api/'))).toEqual([])
    const demoDocSlugs = new Set(['quick-start', 'reactivity', 'components'])
    expect(files).not.toContain('assets/js/pages/docs/introduction.js')

    for (const slug of expectedDocSlugs) {
      expect(files).toContain(`docs/${slug}.html`)
      expect(files).toContain(`docs/${slug}.md`)
      const html = read(`docs/${slug}.html`)
      const expectedJs = demoDocSlugs.has(slug)
        ? `../assets/js/pages/docs/${slug}.js`
        : '../assets/js/pages/docs-slug.js'
      expectAll(html, [
        `../${unoFile}`,
        `../${transFile}`,
        '../assets/css/components/docs-slug.css',
        '../assets/css/components/page-toc.css',
        expectedJs,
      ])
      expect(html).not.toContain('<!--[-->')
    }

    for (const slug of expectedApiSlugs) {
      expect(files).toContain(`api/${slug}.html`)
      expect(files).toContain(`api/${slug}.md`)
      const html = read(`api/${slug}.html`)
      expectAll(html, [
        '../assets/css/components/api-slug.css',
        '../assets/css/components/page-toc.css',
        '../assets/js/pages/api-slug.js',
      ])
      expect(html).not.toContain('<!--[-->')
    }

    const homeHtml = read('index.html')
    expectAll(homeHtml, [
      '<script type="speculationrules">',
      'i-lucide-sun',
      'i-lucide-moon',
      'class="shiki',
      '--shiki-light:',
      '--shiki-dark:',
      'data-prefetch="eager"',
    ])
    expect(homeHtml).not.toMatch(/<span[^>]*i-lucide-sun[^>]*data-v-theme-toggle/)
    expect(homeHtml).not.toMatch(/href="[^"]*playground\/index\.html"[^>]*data-prefetch="eager"/)

    const playgroundHtml = read('playground/index.html')
    expect(playgroundHtml).not.toContain('<textarea')
    expectAll(playgroundHtml, [
      'data-ref="editorHost"',
      'max-w-[1440px]',
      'lg:grid-cols-2',
      '<iframe',
      'sandbox="allow-scripts"',
    ])

    const playgroundJs = read('assets/js/pages/playground/index.js')
    expectAll(playgroundJs, [
      '../../vendor/',
      'compileSfcBrowser',
      'VueStaticCompileError',
      'createPlaygroundEditor',
      'MutationObserver',
    ])
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)
    // Static v-for member accesses (e.g. tab.id) should fold to plain string literals instead of object literals
    expect(playgroundJs).not.toContain('}.id')
    expect(playgroundJs).toContain('activeTab === "js"')

    const vendorJsFiles = files.filter(
      (f) => f.startsWith('assets/js/vendor/') && f.endsWith('.js'),
    )
    expect(vendorJsFiles.length).toBeGreaterThan(0)
    for (const vf of vendorJsFiles) {
      expect(read(vf), `Node builtin leak in ${vf}`).not.toMatch(/from\s+['"]node:/)
    }

    const demoBlockJs = read('assets/js/components/demo-block.js')
    expectAll(demoBlockJs, ['selectHtml', 'selectCss', 'selectJs', 'navigator.clipboard'])
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const sharedDocJs = read('assets/js/pages/docs-slug.js')
    expectAll(sharedDocJs, [
      '../components/docs-layout.js',
      '../components/layout.js',
      '../components/page-toc.js',
    ])
    expect(sharedDocJs).not.toContain('demo-block.js')

    expectAll(read('assets/js/pages/api-slug.js'), [
      '../components/api-layout.js',
      '../components/layout.js',
      '../components/page-toc.js',
    ])

    const tocTokens = [
      'initPageToc',
      'aria-current',
      'toc-link-active',
      'requestAnimationFrame',
      'scrollTop',
      'scrollHeight',
      'clientHeight',
      'hashchange',
    ]
    expectAll(read('assets/js/components/page-toc.js'), tocTokens)

    const quickStartDocJs = read('assets/js/pages/docs/quick-start.js')
    expectAll(quickStartDocJs, [
      '../../components/demo-block.js',
      '../../components/quick-start-counter-demo.js',
      '../../components/page-toc.js',
    ])
    expect(quickStartDocJs).not.toContain('syntax-directives-demo.js')

    // Demos start collapsed by default and docs render build-time inline code tags without raw **
    expectAll(read('docs/introduction.html'), ['data-prerender="eager"', 'class="doc-inline-code"'])
    expect(read('docs/introduction.html')).not.toContain('**')
    expect(read('docs/best-practices.html')).not.toContain('**')
    expectAll(read('docs/quick-start.html'), ['class="shiki', 'style="display: none"'])
    expectAll(read('docs/node-compiler.html'), ['@vue-static-template/node', 'compileFile'])
    expectAll(read('docs/node-compiler.md'), ['@vue-static-template/node', 'compileFile'])
    expectAll(read('docs/core-and-browser.html'), ['@vue-static-template/core', 'CompilerRuntime'])
    expectAll(read('docs/core-and-browser.md'), ['@vue-static-template/core', 'CompilerRuntime'])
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
        'page-toc.js',
        'ui-interactive-demo.js',
        'ui-dialog.js',
        'ui-tabs.js',
        'ui-switch.js',
        'docs-layout.js',
        'layout.js',
        'theme-toggle.js',
      ].map((dep) => `<link rel="modulepreload" href="../assets/js/components/${dep}" />`),
    ])
    expect(componentsDocHtml).not.toContain(
      'rel="modulepreload" href="../assets/js/pages/docs/components.js"',
    )

    const apiCoreHtml = read('api/core.html')
    expectAll(apiCoreHtml, [
      'compileSfcBrowser',
      'CompilerRuntime',
      ...['api-layout.js', 'layout.js', 'page-toc.js', 'theme-toggle.js'].map(
        (dep) => `<link rel="modulepreload" href="../assets/js/components/${dep}" />`,
      ),
    ])
    expect(apiCoreHtml).not.toContain('rel="modulepreload" href="../assets/js/pages/api-slug.js"')

    const unoCss = read(unoFile!)
    expectAll(unoCss, [
      '.bg-emerald-50',
      '.bg-primary',
      '.i-lucide-sun',
      '.dark .dark\\:',
      '.bg-violet-50',
    ])

    expect(read(lodashVendor!)).toContain('debounce')
    expect(files.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)

    // Verify every relative href/src across all HTML files and every relative import across all JS files
    const attrRe = /\b(?:href|src)="([^"]+)"/g
    for (const htmlFile of files.filter((f) => f.endsWith('.html'))) {
      const content = read(htmlFile)
      const dir = path.posix.dirname(htmlFile)
      attrRe.lastIndex = 0
      let match = attrRe.exec(content)
      while (match !== null) {
        const rawTarget = match[1] ?? ''
        if (rawTarget.startsWith('#')) {
          expect(content, `Missing anchor #${rawTarget.slice(1)} in ${htmlFile}`).toContain(
            `id="${rawTarget.slice(1)}"`,
          )
        } else if (!rawTarget.startsWith('http://') && !rawTarget.startsWith('https://')) {
          const cleanTarget = rawTarget.split('#')[0] ?? rawTarget
          const resolved = path.posix.normalize(path.posix.join(dir, cleanTarget))
          expect(files, `Broken link "${rawTarget}" in ${htmlFile}`).toContain(resolved)
        }
        match = attrRe.exec(content)
      }
    }

    const importRe = /^\s*import\s+(?:(?!\bfrom\b)[^;])*?\s+from\s+['"](\.\.?\/[^'"]+)['"]/gm
    for (const jsFile of files.filter((f) => f.endsWith('.js'))) {
      const content = read(jsFile)
      const dir = path.posix.dirname(jsFile)
      importRe.lastIndex = 0
      let match = importRe.exec(content)
      while (match !== null) {
        const spec = match[1] ?? ''
        const resolved = path.posix.normalize(path.posix.join(dir, spec))
        expect(files, `Broken JS import "${spec}" in ${jsFile}`).toContain(resolved)
        match = importRe.exec(content)
      }
    }
  }, 30_000)

  it('serves multi-page & batch routes and resolves Layout A virtual modules in dev server mode', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const server = await createServer({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3({ dark: 'class' })] }), vueStatic()],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf-8')

      const homeHtml = await server.transformIndexHtml('/', rawHtml)
      expect(homeHtml).toContain('/__vue-static/assets/css/uno.css')
      expect(homeHtml).toContain('/__vue-static/assets/css/transitions.css')
      expect(homeHtml).toContain('/__vue-static/assets/js/pages/index.js')

      expect(await server.transformIndexHtml('/docs/quick-start', rawHtml)).toContain(
        'class="shiki',
      )
      expect(await server.transformIndexHtml('/docs/reactivity', rawHtml)).toContain(
        'class="doc-inline-code"',
      )
      expect(await server.transformIndexHtml('/docs/engineering-and-ai', rawHtml)).toContain(
        'eslint.config.mjs',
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

      const moduleChecks: Array<[string, string]> = [
        ['/__vue-static/assets/js/pages/index.js', 'initCounter'],
        ['/__vue-static/assets/js/pages/playground/index.js', 'compileSfcBrowser'],
        [
          '/__vue-static/assets/js/vendor/@vue-static-template/core/browser.js',
          'compileSfcBrowser',
        ],
        ['/__vue-static/assets/js/vendor/site/playground/editor.js', 'createPlaygroundEditor'],
        ['/__vue-static/assets/js/components/counter.js', 'initCounter'],
        ['/__vue-static/assets/js/components/page-toc.js', 'initPageToc'],
        ['/__vue-static/assets/js/vendor/lodash-es.js', 'debounce'],
      ]
      for (const [modUrl, expectedToken] of moduleChecks) {
        const mod = await server.transformRequest(modUrl)
        expect(mod?.code).toContain(expectedToken)
      }
    } finally {
      await server.close()
    }
  }, 30_000)
})
