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

    expect(files).toContain('index.html')
    expect(files).toContain('404.html')
    expect(files).toContain('playground/index.html')
    expect(files).toContain('assets/css/uno.css')
    expect(files).toContain('assets/css/transitions.css')
    expect(files).toContain('assets/css/components/docs-slug.css')
    expect(files).toContain('assets/css/components/api-slug.css')
    expect(files).toContain('assets/js/pages/api-slug.js')
    expect(files).toContain('assets/js/pages/playground/index.js')
    expect(files).toContain('assets/js/components/demo-block.js')
    expect(files).toContain('assets/js/components/quick-start-counter-demo.js')
    expect(files).toContain('assets/js/components/syntax-directives-demo.js')
    expect(files).toContain('assets/js/components/ui-interactive-demo.js')
    expect(files).not.toContain('assets/js/components/ui-primitives-demo.js')
    expect(files).not.toContain('assets/js/components/ui-native-overlay-demo.js')
    expect(files).toContain('assets/js/components/theme-toggle.js')
    expect(files).not.toContain('assets/js/components/accent-picker.js')
    expect(files).toContain('assets/js/components/ui-dialog.js')
    expect(files).toContain('assets/js/components/ui-tabs.js')
    expect(files).toContain('assets/js/components/ui-switch.js')
    expect(files).toContain('assets/js/components/counter.js')
    expect(files).toContain('assets/js/vendor/lodash-es.js')
    expect(files).toContain('assets/js/vendor/@vue-static-template/core/browser.js')
    expect(files).toContain('assets/js/vendor/site/playground/editor.js')
    expect(files).not.toContain('assets/js/components/feature-card.js')
    expect(files).not.toContain('assets/js/components/ui-button.js')
    expect(files).not.toContain('assets/js/components/ui-badge.js')
    expect(files).not.toContain('assets/js/components/ui-card.js')
    expect(files).not.toContain('assets/js/components/ui-alert.js')
    expect(files).not.toContain('assets/js/components/ui-accordion.js')
    expect(files).not.toContain('assets/js/components/ui-popover.js')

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

    const homeHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    expect(homeHtml).toContain('<script type="speculationrules">')
    expect(homeHtml).not.toContain('data-accent=')
    expect(homeHtml).not.toContain('vst-accent')
    expect(homeHtml).toContain('i-lucide-sun')
    expect(homeHtml).toContain('i-lucide-moon')
    expect(homeHtml).toContain('class="shiki')
    expect(homeHtml).toContain('--shiki-light:')
    expect(homeHtml).toContain('--shiki-dark:')
    expect(homeHtml).not.toMatch(/<span[^>]*i-lucide-sun[^>]*data-v-theme-toggle/)

    const playgroundHtml = fs.readFileSync(path.join(outDir, 'playground/index.html'), 'utf-8')
    expect(playgroundHtml).not.toContain('<textarea')
    expect(playgroundHtml).toContain('data-ref="editorHost"')
    expect(playgroundHtml).toContain('max-w-[1440px]')
    expect(playgroundHtml).toContain('lg:grid-cols-2')
    expect(playgroundHtml).toContain('<iframe')
    expect(playgroundHtml).toContain('sandbox="allow-scripts"')
    expect(playgroundHtml).toContain('计数器')
    expect(playgroundHtml).toContain('纯静态卡片')
    expect(playgroundHtml).toContain('动态列表')
    expect(playgroundHtml).toContain('报错体验')
    expect(playgroundHtml).toContain('实时预览')
    expect(playgroundHtml).toContain('HTML 产物')
    expect(playgroundHtml).toContain('CSS 产物')
    expect(playgroundHtml).toContain('JS 产物')

    const playgroundJs = fs.readFileSync(
      path.join(outDir, 'assets/js/pages/playground/index.js'),
      'utf-8',
    )
    expect(playgroundJs).toContain('../../vendor/@vue-static-template/core/browser.js')
    expect(playgroundJs).toContain('../../vendor/site/playground/editor.js')
    expect(playgroundJs).toContain('compileSfcBrowser')
    expect(playgroundJs).toContain('VueStaticCompileError')
    expect(playgroundJs).toContain('createPlaygroundEditor')
    expect(playgroundJs).toContain('MutationObserver')
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const editorVendorJs = fs.readFileSync(
      path.join(outDir, 'assets/js/vendor/site/playground/editor.js'),
      'utf-8',
    )
    expect(editorVendorJs).toContain('createPlaygroundEditor')
    expect(editorVendorJs).not.toMatch(/from\s+['"]node:/)

    const browserCoreVendorJs = fs.readFileSync(
      path.join(outDir, 'assets/js/vendor/@vue-static-template/core/browser.js'),
      'utf-8',
    )
    expect(browserCoreVendorJs).toContain('compileSfcBrowser')
    expect(browserCoreVendorJs).toContain('VueStaticCompileError')
    expect(browserCoreVendorJs).not.toMatch(/from\s+['"]node:/)

    const demoBlockJs = fs.readFileSync(
      path.join(outDir, 'assets/js/components/demo-block.js'),
      'utf-8',
    )
    expect(demoBlockJs).toContain('收起源码')
    expect(demoBlockJs).toContain('selectHtml')
    expect(demoBlockJs).toContain('selectCss')
    expect(demoBlockJs).toContain('selectJs')
    expect(demoBlockJs).toContain('navigator.clipboard')
    expect(demoBlockJs).toContain('.then(')
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const introDocJs = fs.readFileSync(
      path.join(outDir, 'assets/js/pages/docs/introduction.js'),
      'utf-8',
    )
    expect(introDocJs).toContain('../../components/docs-layout.js')
    expect(introDocJs).toContain('../../components/layout.js')
    expect(introDocJs).not.toContain('demo-block.js')
    expect(introDocJs).not.toContain('quick-start-counter-demo.js')

    const quickStartDocJs = fs.readFileSync(
      path.join(outDir, 'assets/js/pages/docs/quick-start.js'),
      'utf-8',
    )
    expect(quickStartDocJs).toContain('../../components/demo-block.js')
    expect(quickStartDocJs).toContain('../../components/quick-start-counter-demo.js')
    expect(quickStartDocJs).not.toContain('syntax-directives-demo.js')

    const introDocHtml = fs.readFileSync(path.join(outDir, 'docs/introduction.html'), 'utf-8')
    expect(introDocHtml).toContain('data-prerender="eager"')

    const quickStartHtml = fs.readFileSync(path.join(outDir, 'docs/quick-start.html'), 'utf-8')
    expect(quickStartHtml).toContain('Vue SFC 源码')
    expect(quickStartHtml).toContain('编译后 HTML')
    expect(quickStartHtml).toContain('编译后 CSS')
    expect(quickStartHtml).toContain('编译后 JS')
    expect(quickStartHtml).toContain('class="shiki')

    const componentsDocHtml = fs.readFileSync(path.join(outDir, 'docs/components.html'), 'utf-8')
    expect(componentsDocHtml).toContain('零运行时 UI 组件库')
    expect(componentsDocHtml).toContain('popover="auto"')
    expect(componentsDocHtml).toContain('<dialog')
    expect(componentsDocHtml).toContain('role="switch"')
    expect(componentsDocHtml).toContain('<details')

    const bestPracticesHtml = fs.readFileSync(
      path.join(outDir, 'docs/best-practices.html'),
      'utf-8',
    )
    expect(bestPracticesHtml).toContain('最佳实践、工程化和 AI 接入')
    expect(bestPracticesHtml).toContain('eslint.config.mjs')
    expect(bestPracticesHtml).toContain('llms.txt')

    const apiCoreHtml = fs.readFileSync(path.join(outDir, 'api/core.html'), 'utf-8')
    expect(apiCoreHtml).toContain('类型签名')
    expect(apiCoreHtml).toContain('compileSfcBrowser')
    expect(apiCoreHtml).toContain('CompilerRuntime')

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
      expect(componentsRouteHtml).toContain('零运行时 UI 组件库')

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
