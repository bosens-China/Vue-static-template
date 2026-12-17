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
      build: {
        outDir,
        emptyOutDir: true,
      },
      plugins: [
        UnoCSS({ configFile: path.join(siteRoot, 'uno.config.ts') }),
        vueStatic({ staticFiles: () => createSiteLlmsFiles() }),
      ],
    })

    const files = listFilesRecursive(outDir)
    const expectedDocs = [
      'docs/introduction.html',
      'docs/quick-start.html',
      'docs/syntax.html',
      'docs/layouts-and-routing.html',
      'docs/best-practices.html',
      'docs/vite-and-unocss.html',
      'docs/components.html',
    ]
    const expectedApis = ['api/core.html', 'api/vite-plugin.html', 'api/macros.html']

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
    expect(files).toContain('favicon.svg')
    expect(files).toContain('llms.txt')
    expect(files).toContain('llms-full.txt')
    expect(files).toContain('docs/introduction.md')
    expect(files).toContain('docs/best-practices.md')
    expect(files).toContain('docs/components.md')
    expect(files).toContain('api/core.md')

    const llmsTxt = fs.readFileSync(path.join(outDir, 'llms.txt'), 'utf-8')
    expect(llmsTxt).toContain('https://bosens-china.github.io/Vue-static-template/llms-full.txt')
    expect(llmsTxt).toContain(
      'https://bosens-china.github.io/Vue-static-template/docs/introduction.md',
    )
    expect(llmsTxt).toContain(
      'https://bosens-china.github.io/Vue-static-template/docs/best-practices.md',
    )
    expect(llmsTxt).toContain(
      'https://bosens-china.github.io/Vue-static-template/docs/components.md',
    )
    expect(llmsTxt).toContain('https://bosens-china.github.io/Vue-static-template/api/core.md')

    const llmsFull = fs.readFileSync(path.join(outDir, 'llms-full.txt'), 'utf-8')
    expect(llmsFull.startsWith('# Vue Static Template 完整文档\n\n> ')).toBe(true)

    const requiredAssets = [
      'index.html',
      '404.html',
      'playground/index.html',
      'assets/css/uno.css',
      'assets/css/transitions.css',
      'assets/css/components/docs-slug.css',
      'assets/css/components/api-slug.css',
      'assets/js/pages/api-slug.js',
      'assets/js/pages/playground/index.js',
      'assets/js/components/demo-block.js',
      'assets/js/components/quick-start-counter-demo.js',
      'assets/js/components/syntax-directives-demo.js',
      'assets/js/components/ui-interactive-demo.js',
      'assets/js/components/theme-toggle.js',
      'assets/js/components/ui-dialog.js',
      'assets/js/components/ui-tabs.js',
      'assets/js/components/ui-switch.js',
      'assets/js/components/counter.js',
      'assets/js/vendor/lodash-es.js',
      'assets/js/vendor/@vue-static-template/core/browser.js',
      'assets/js/vendor/site/playground/editor.js',
    ]
    for (const asset of requiredAssets) expect(files).toContain(asset)
    const omittedJs = [
      'ui-primitives-demo',
      'ui-native-overlay-demo',
      'accent-picker',
      'feature-card',
      'ui-button',
      'ui-badge',
      'ui-card',
      'ui-alert',
      'ui-accordion',
      'ui-popover',
    ]
    for (const name of omittedJs) expect(files).not.toContain(`assets/js/components/${name}.js`)

    // Deduplicated batch entry JS for uniform api/*.html; docs/*.html splits per-page so demo-free pages stay lean
    expect(files.filter((f) => f.startsWith('assets/js/pages/api/'))).toEqual([])

    for (const docPage of expectedDocs) {
      expect(files).toContain(docPage)
      const slug = path.posix.basename(docPage, '.html')
      const html = fs.readFileSync(path.join(outDir, docPage), 'utf-8')
      expect(html).toContain('../assets/css/uno.css')
      expect(html).toContain('../assets/css/transitions.css')
      expect(html).toContain('../assets/css/components/docs-slug.css')
      expect(html).toContain(`../assets/js/pages/docs/${slug}.js`)
      expect(html).not.toContain('<!--[-->')
    }

    for (const apiPage of expectedApis) {
      expect(files).toContain(apiPage)
      const html = fs.readFileSync(path.join(outDir, apiPage), 'utf-8')
      expect(html).toContain('../assets/css/components/api-slug.css')
      expect(html).toContain('../assets/js/pages/api-slug.js')
      expect(html).not.toContain('<!--[-->')
    }

    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')
    const expectAll = (text: string, tokens: string[]) => {
      for (const token of tokens) expect(text).toContain(token)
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
    expect(homeHtml).not.toContain('data-accent=')
    expect(homeHtml).not.toContain('vst-accent')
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
      '计数器',
      '纯静态卡片',
      '动态列表',
      '报错体验',
      '实时预览',
      'HTML 产物',
      'CSS 产物',
      'JS 产物',
    ])

    const playgroundJs = read('assets/js/pages/playground/index.js')
    expectAll(playgroundJs, [
      '../../vendor/@vue-static-template/core/browser.js',
      '../../vendor/site/playground/editor.js',
      'compileSfcBrowser',
      'VueStaticCompileError',
      'createPlaygroundEditor',
      'MutationObserver',
    ])
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const editorVendorJs = read('assets/js/vendor/site/playground/editor.js')
    expect(editorVendorJs).toContain('createPlaygroundEditor')
    expect(editorVendorJs).not.toMatch(/from\s+['"]node:/)

    const browserCoreVendorJs = read('assets/js/vendor/@vue-static-template/core/browser.js')
    expectAll(browserCoreVendorJs, ['compileSfcBrowser', 'VueStaticCompileError'])
    expect(browserCoreVendorJs).not.toMatch(/from\s+['"]node:/)

    const demoBlockJs = read('assets/js/components/demo-block.js')
    expectAll(demoBlockJs, [
      '收起源码',
      'selectHtml',
      'selectCss',
      'selectJs',
      'navigator.clipboard',
      '.then(',
    ])
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const introDocJs = read('assets/js/pages/docs/introduction.js')
    expectAll(introDocJs, ['../../components/docs-layout.js', '../../components/layout.js'])
    expect(introDocJs).not.toContain('demo-block.js')
    expect(introDocJs).not.toContain('quick-start-counter-demo.js')

    const quickStartDocJs = read('assets/js/pages/docs/quick-start.js')
    expectAll(quickStartDocJs, [
      '../../components/demo-block.js',
      '../../components/quick-start-counter-demo.js',
    ])
    expect(quickStartDocJs).not.toContain('syntax-directives-demo.js')

    expect(read('docs/introduction.html')).toContain('data-prerender="eager"')
    expectAll(read('docs/quick-start.html'), [
      'Vue SFC 源码',
      '编译后 HTML',
      '编译后 CSS',
      '编译后 JS',
      'class="shiki',
    ])

    const componentsDocHtml = read('docs/components.html')
    expectAll(componentsDocHtml, [
      'Vue 生态改造与组件库接入',
      'popover="auto"',
      '<dialog',
      'role="switch"',
      '<details',
      ...[
        'demo-block.js',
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

    expectAll(read('docs/best-practices.html'), [
      '最佳实践、工程化和 AI 接入',
      '多页切换性能优化建议',
      'eslint.config.mjs',
      'llms.txt',
    ])

    const apiCoreHtml = read('api/core.html')
    expectAll(apiCoreHtml, [
      '类型签名',
      'compileSfcBrowser',
      'CompilerRuntime',
      ...['api-layout.js', 'layout.js', 'theme-toggle.js'].map(
        (dep) => `<link rel="modulepreload" href="../assets/js/components/${dep}" />`,
      ),
    ])
    expect(apiCoreHtml).not.toContain('rel="modulepreload" href="../assets/js/pages/api-slug.js"')

    const unoCss = fs.readFileSync(path.join(outDir, 'assets/css/uno.css'), 'utf-8')
    expect(unoCss).toContain('.bg-emerald-50')
    expect(unoCss).toContain('.bg-primary')
    expect(unoCss).toContain('.i-lucide-sun')
    expect(unoCss).toContain('.i-lucide-code-2')
    expect(unoCss).toContain('.dark .dark\\:')
    expect(unoCss).not.toContain('.bg-violet-50')

    const viteDocPageCss = fs.readFileSync(
      path.join(outDir, 'assets/css/pages/docs/vite-and-unocss.css'),
      'utf-8',
    )
    expect(viteDocPageCss).toContain('.bg-violet-50')

    const vendorJs = fs.readFileSync(path.join(outDir, 'assets/js/vendor/lodash-es.js'), 'utf-8')
    expect(vendorJs).toContain('debounce')
    expect(files.some((f) => f.includes('shiki') || f.includes('marked'))).toBe(false)

    // Verify every relative href/src across all HTML files and every relative import across all JS files
    const htmlFiles = files.filter((f) => f.endsWith('.html'))
    const attrRe = /\b(?:href|src)="([^"]+)"/g
    for (const htmlFile of htmlFiles) {
      const content = fs.readFileSync(path.join(outDir, htmlFile), 'utf-8')
      const dir = path.posix.dirname(htmlFile)
      let match = attrRe.exec(content)
      while (match !== null) {
        const rawTarget = match[1] ?? ''
        if (rawTarget.startsWith('#')) {
          const anchorId = rawTarget.slice(1)
          expect(content, `Missing anchor #${anchorId} in ${htmlFile}`).toContain(
            `id="${anchorId}"`,
          )
        } else if (!rawTarget.startsWith('http://') && !rawTarget.startsWith('https://')) {
          const cleanTarget = rawTarget.split('#')[0] ?? rawTarget
          const resolved = path.posix.normalize(path.posix.join(dir, cleanTarget))
          expect(files, `Broken link "${rawTarget}" in ${htmlFile}`).toContain(resolved)
        }
        match = attrRe.exec(content)
      }
    }

    const jsFiles = files.filter((f) => f.endsWith('.js'))
    const importRe = /^\s*import\s+(?:(?!\bfrom\b)[^;])*?\s+from\s+['"](\.\.?\/[^'"]+)['"]/gm
    for (const jsFile of jsFiles) {
      const content = fs.readFileSync(path.join(outDir, jsFile), 'utf-8')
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
      optimizeDeps: {
        holdUntilCrawlEnd: false,
        noDiscovery: true,
      },
      server: {
        middlewareMode: true,
      },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(siteRoot, 'index.html'), 'utf-8')

      const homeHtml = await server.transformIndexHtml('/', rawHtml)
      expect(homeHtml).toContain('/__vue-static/assets/css/uno.css')
      expect(homeHtml).toContain('/__vue-static/assets/css/transitions.css')
      expect(homeHtml).toContain('/__vue-static/assets/js/pages/index.js')

      const docRouteHtml = await server.transformIndexHtml('/docs/quick-start', rawHtml)
      expect(docRouteHtml).toContain('快速上手')
      expect(docRouteHtml).toContain('编译后 HTML')

      const componentsRouteHtml = await server.transformIndexHtml('/docs/components', rawHtml)
      expect(componentsRouteHtml).toContain('Vue 生态改造与组件库接入')

      const apiRouteHtml = await server.transformIndexHtml('/api/core', rawHtml)
      expect(apiRouteHtml).toContain('compilePage(options)')

      const playgroundHtml = await server.transformIndexHtml('/playground/', rawHtml)
      expect(playgroundHtml).toContain('/__vue-static/assets/js/pages/playground/index.js')

      const indexMod = await server.transformRequest('/__vue-static/assets/js/pages/index.js')
      expect(indexMod?.code).toContain('initCounter')

      const playgroundMod = await server.transformRequest(
        '/__vue-static/assets/js/pages/playground/index.js',
      )
      expect(playgroundMod?.code).toContain('compileSfcBrowser')
      expect(playgroundMod?.code).toContain('VueStaticCompileError')

      const browserVendorMod = await server.transformRequest(
        '/__vue-static/assets/js/vendor/@vue-static-template/core/browser.js',
      )
      expect(browserVendorMod?.code).toContain('compileSfcBrowser')

      const editorVendorMod = await server.transformRequest(
        '/__vue-static/assets/js/vendor/site/playground/editor.js',
      )
      expect(editorVendorMod?.code).toContain('createPlaygroundEditor')

      const counterMod = await server.transformRequest(
        '/__vue-static/assets/js/components/counter.js',
      )
      expect(counterMod?.code).toContain('initCounter')
      expect(counterMod?.code).toContain('debounce')

      const vendorMod = await server.transformRequest('/__vue-static/assets/js/vendor/lodash-es.js')
      expect(vendorMod?.code).toContain('debounce')
    } finally {
      await server.close()
    }
  }, 30_000)
})
