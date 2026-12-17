import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { injectIntoHtmlShell } from '../src/html.js'
import { substituteRouteParams } from '../src/assets/paths-loader.js'
import { createVendorEntrySource } from '../src/assets/vendor.js'
import { vueStatic } from '../src/index.js'

const tempDirs: string[] = []
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function createTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-plugin-test-'))
  tempDirs.push(dir)

  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
  }

  return dir
}

function listFilesRecursive(dir: string, base = dir): string[] {
  const results: string[] = []
  if (!fs.existsSync(dir)) {
    return results
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(abs, base))
    } else {
      results.push(path.relative(base, abs).split(path.sep).join('/'))
    }
  }

  return results.sort()
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('vite-plugin-vue-static Layout A & multi-page SSG', () => {
  it('builds a single-page src/pages/index.vue under assets/css/ with zero JS and zero transitions.css', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Default</title>
  </head>
  <body></body>
</html>
`,
      'src/data/items.json': JSON.stringify([
        { title: 'Alpha', desc: 'First static item' },
        { title: 'Beta', desc: 'Second static item' },
      ]),
      'src/data/meta.ts': `export const pageTitle: string = 'Pure Static Showcase'\n`,
      'src/components/BadgeCard.vue': `<script>
const { title, desc = '' } = defineProps<{
  title: string
  desc?: string
}>()
</script>

<template>
  <article class="badge-card p-4 rounded-lg bg-white">
    <h2 class="text-lg font-bold">{{ title }}</h2>
    <p class="text-sm text-slate-600">{{ desc }}</p>
  </article>
</template>

<style scoped>
.badge-card {
  border: 1px solid #e2e8f0;
}
</style>
`,
      'src/pages/index.vue': `<script>
import items from '../data/items.json'
import { pageTitle } from '../data/meta'
import BadgeCard from '../components/BadgeCard.vue'

definePageMeta({
  title: 'Pure Static Page',
  description: 'Zero JS output',
  lang: 'zh-CN',
})
</script>

<template>
  <main class="max-w-3xl mx-auto p-6">
    <h1 class="text-2xl font-bold">{{ pageTitle }}</h1>
    <div class="grid gap-4">
      <BadgeCard v-for="item in items" :title="item.title" :desc="item.desc" />
    </div>
  </main>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    expect(files).not.toContain('assets/css/transitions.css')
    expect(files).toContain('index.html')
    expect(files).toContain('assets/css/uno.css')
    expect(files).toContain('assets/css/components/badge-card.css')

    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('<title>Pure Static Page</title>')
    expect(html).toContain('./assets/css/uno.css')
    expect(html).toContain('./assets/css/components/badge-card.css')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<!--[-->')
  })

  it('batch-renders [slug].vue with .paths.json and .paths.ts, inherits layouts, merges meta, and emits zero JS', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Batch Demo</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<script>
const { pageTitle = '' } = defineProps<{ pageTitle?: string }>()
</script>
<template>
  <div class="root-layout"><header>{{ pageTitle }}</header><slot /></div>
</template>
`,
      'src/pages/posts/[slug].paths.json': JSON.stringify([
        {
          params: { slug: 'hello-json' },
          props: { heading: 'From JSON', toneClass: 'text-rose-600' },
          meta: { title: 'Hello JSON Post', description: 'Generated from .paths.json' },
        },
      ]),
      'src/pages/posts/[slug].vue': `<script>
const { heading, toneClass = '' } = defineProps<{
  heading: string
  toneClass?: string
}>()
</script>
<template>
  <article :class="toneClass"><h1>{{ heading }}</h1></article>
</template>
`,
      'src/pages/notes/[id].paths.ts': `export default async function () {
  return [
    {
      params: { id: 'first-note' },
      props: { body: 'Loaded via async TS paths' },
      meta: { title: 'First Note', description: 'Async TS loader' },
    },
  ]
}
`,
      'src/pages/notes/[id].vue': `<script>
const { body } = defineProps<{ body: string }>()
</script>
<template>
  <p class="p-4">{{ body }}</p>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    expect(files).toContain('posts/hello-json.html')
    expect(files).toContain('notes/first-note.html')
    expect(files).toContain('assets/css/transitions.css')
    expect(files).toContain('assets/css/uno.css')

    const postHtml = fs.readFileSync(path.join(distDir, 'posts/hello-json.html'), 'utf-8')
    expect(postHtml).toContain('<title>Hello JSON Post</title>')
    expect(postHtml).toContain('<header>Hello JSON Post</header>')
    expect(postHtml).toContain('../assets/css/pages/posts/hello-json.css')
    expect(postHtml).not.toContain('<script')

    const postPageCss = fs.readFileSync(
      path.join(distDir, 'assets/css/pages/posts/hello-json.css'),
      'utf-8',
    )
    expect(postPageCss).toContain('.text-rose-600')
  })

  it('throws a clear Chinese error when a [slug].vue page is missing its companion .paths file', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
      'src/pages/docs/[slug].vue': `<template><main>Missing paths</main></template>`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/缺少配套的路径数据文件/)
  })

  it('builds site/ in Layout A with deduplicated batch JS/CSS, on-demand data-v-*, Shiki, and valid links + imports', async () => {
    const siteRoot = path.join(repoRoot, 'site')
    const outDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-site-dist-'))
    tempDirs.push(outDir)

    await build({
      root: siteRoot,
      configFile: false,
      logLevel: 'silent',
      build: {
        outDir,
        emptyOutDir: true,
      },
      plugins: [UnoCSS({ configFile: path.join(siteRoot, 'uno.config.ts') }), vueStatic()],
    })

    const files = listFilesRecursive(outDir)
    const expectedDocs = [
      'docs/introduction.html',
      'docs/quick-start.html',
      'docs/syntax.html',
      'docs/layouts-and-routing.html',
      'docs/vite-and-unocss.html',
    ]
    const expectedApis = ['api/core.html', 'api/vite-plugin.html', 'api/macros.html']

    // Layout A invariant: outside assets/, ONLY .html files exist
    const nonHtmlOutsideAssets = files.filter(
      (f) => !f.startsWith('assets/') && !f.endsWith('.html'),
    )
    expect(nonHtmlOutsideAssets).toEqual([])

    expect(files).toContain('index.html')
    expect(files).toContain('404.html')
    expect(files).toContain('playground/index.html')
    expect(files).toContain('assets/css/uno.css')
    expect(files).toContain('assets/css/transitions.css')
    expect(files).toContain('assets/css/components/docs-slug.css')
    expect(files).toContain('assets/css/components/api-slug.css')
    expect(files).toContain('assets/js/pages/docs-slug.js')
    expect(files).toContain('assets/js/pages/api-slug.js')
    expect(files).toContain('assets/js/pages/playground/index.js')
    expect(files).toContain('assets/js/components/demo-block.js')
    expect(files).toContain('assets/js/components/theme-toggle.js')
    expect(files).not.toContain('assets/js/components/accent-picker.js')
    expect(files).toContain('assets/js/components/ui-dialog.js')
    expect(files).toContain('assets/js/components/ui-tabs.js')
    expect(files).toContain('assets/js/components/ui-switch.js')
    expect(files).toContain('assets/js/components/counter.js')
    expect(files).toContain('assets/js/vendor/lodash-es.js')
    expect(files).not.toContain('assets/js/components/feature-card.js')
    expect(files).not.toContain('assets/js/components/ui-button.js')
    expect(files).not.toContain('assets/js/components/ui-badge.js')
    expect(files).not.toContain('assets/js/components/ui-card.js')
    expect(files).not.toContain('assets/js/components/ui-alert.js')
    expect(files).not.toContain('assets/js/components/ui-accordion.js')
    expect(files).not.toContain('assets/js/components/ui-popover.js')

    // Deduplicated batch entry JS: zero per-slug docs/*.js or api/*.js files
    expect(files.filter((f) => f.startsWith('assets/js/pages/docs/'))).toEqual([])
    expect(files.filter((f) => f.startsWith('assets/js/pages/api/'))).toEqual([])

    for (const docPage of expectedDocs) {
      expect(files).toContain(docPage)
      const html = fs.readFileSync(path.join(outDir, docPage), 'utf-8')
      expect(html).toContain('../assets/css/uno.css')
      expect(html).toContain('../assets/css/transitions.css')
      expect(html).toContain('../assets/css/components/docs-slug.css')
      expect(html).toContain('../assets/js/pages/docs-slug.js')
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
    expect(homeHtml).not.toContain('data-accent=')
    expect(homeHtml).not.toContain('vst-accent')
    expect(homeHtml).toContain('i-lucide-sun')
    expect(homeHtml).toContain('i-lucide-moon')
    expect(homeHtml).toContain('class="shiki')
    expect(homeHtml).toContain('--shiki-light:')
    expect(homeHtml).toContain('--shiki-dark:')
    // On-demand data-v-*: Lucide icon spans inside ThemeToggle should NOT carry data-v-theme-toggle
    expect(homeHtml).not.toMatch(/<span[^>]*i-lucide-sun[^>]*data-v-theme-toggle/)

    const playgroundHtml = fs.readFileSync(path.join(outDir, 'playground/index.html'), 'utf-8')
    expect(playgroundHtml).toContain('class="shiki')
    expect(playgroundHtml).toContain('popover="auto"')
    expect(playgroundHtml).toContain('<dialog')
    expect(playgroundHtml).toContain('aria-selected')
    expect(playgroundHtml).toContain('零运行时 UiCard')
    // First-paint SSR pre-rendering for statically known initial dynamic v-for & v-if
    expect(playgroundHtml).toMatch(/<li[^>]*>\s*验证零水合注释静态展开\s*<\/li>/)
    expect(playgroundHtml).toMatch(/<li[^>]*>\s*验证多实例 Counter 状态隔离\s*<\/li>/)
    expect(playgroundHtml).toContain('动态 v-if 当前处于折叠状态。')

    const playgroundJs = fs.readFileSync(
      path.join(outDir, 'assets/js/pages/playground/index.js'),
      'utf-8',
    )
    expect(playgroundJs).toContain('../../components/counter.js')
    expect(playgroundJs).toContain('../../components/demo-block.js')
    expect(playgroundJs).toContain('验证零水合注释静态展开')
    expect(playgroundJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const demoBlockJs = fs.readFileSync(
      path.join(outDir, 'assets/js/components/demo-block.js'),
      'utf-8',
    )
    expect(demoBlockJs).toContain('收起源码')
    expect(demoBlockJs).toContain('navigator.clipboard')
    expect(demoBlockJs).toContain('.then(')
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const docsSlugJs = fs.readFileSync(path.join(outDir, 'assets/js/pages/docs-slug.js'), 'utf-8')
    expect(docsSlugJs).toContain('../components/docs-layout.js')
    expect(docsSlugJs).toContain('../components/layout.js')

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
    const importRe = /\bfrom\s+['"](\.\.?\/[^'"]+)['"]/g
    for (const jsFile of jsFiles) {
      const content = fs.readFileSync(path.join(outDir, jsFile), 'utf-8')
      const dir = path.posix.dirname(jsFile)
      let match = importRe.exec(content)
      while (match !== null) {
        const spec = match[1] ?? ''
        const resolved = path.posix.normalize(path.posix.join(dir, spec))
        expect(files, `Broken JS import "${spec}" in ${jsFile}`).toContain(resolved)
        match = importRe.exec(content)
      }
    }
  })

  it('downlevels ESNext JS syntax to target (e.g. es2018) and runs configured PostCSS plugins on emitted CSS', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Target & PostCSS</title></head><body></body></html>
`,
      'src/pages/index.vue': `<script>
const info = ref<{ label?: string }>({ label: 'ready' })
let cache: string | null = null

function handleClick() {
  cache ??= info.value?.label ?? 'fallback'
  info.value = { label: cache }
}
</script>

<template>
  <button class="glass-btn" @click="handleClick">{{ info.label }}</button>
</template>

<style scoped>
.glass-btn {
  backdrop-filter: blur(8px);
}
</style>
`,
    })

    const webkitBackdropPlugin = {
      postcssPlugin: 'test-webkit-backdrop',
      Declaration(decl: { prop: string; value: string; cloneBefore: (o: object) => void }) {
        if (decl.prop === 'backdrop-filter') {
          decl.cloneBefore({ prop: '-webkit-backdrop-filter', value: decl.value })
        }
      },
    }

    const es2018Out = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-es2018-'))
    const es2023Out = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-es2023-'))
    tempDirs.push(es2018Out, es2023Out)

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      css: {
        postcss: {
          plugins: [webkitBackdropPlugin],
        },
      },
      build: { outDir: es2018Out, emptyOutDir: true },
      plugins: [vueStatic({ target: 'es2018' })],
    })

    const es2018Js = fs.readFileSync(path.join(es2018Out, 'assets/js/pages/index.js'), 'utf-8')
    expect(es2018Js).not.toContain('??=')
    expect(es2018Js).not.toContain('?.')

    const es2018Css = fs.readFileSync(path.join(es2018Out, 'assets/css/pages/index.css'), 'utf-8')
    expect(es2018Css).toContain('-webkit-backdrop-filter: blur(8px)')
    expect(es2018Css).toContain('backdrop-filter: blur(8px)')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: es2023Out, emptyOutDir: true },
      plugins: [vueStatic({ target: 'es2023' })],
    })

    const es2023Js = fs.readFileSync(path.join(es2023Out, 'assets/js/pages/index.js'), 'utf-8')
    expect(es2023Js).toContain('??=')
    expect(es2023Js).toContain('?.')
  })

  it('strips (group)/ route groups while applying group layouts and respects explicit Vite base', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Group Test</title></head><body></body></html>
`,
      'src/pages/(marketing)/layout.vue': `<template>
  <div class="mkt-shell"><slot /></div>
</template>
<style scoped>
.mkt-shell { max-width: 960px; }
</style>
`,
      'src/pages/(marketing)/index.vue': `<script>
definePageMeta({ title: 'Marketing Home' })
</script>
<template><h1 class="text-xl">Landing</h1></template>
`,
      'src/pages/(marketing)/about.vue': `<script>
definePageMeta({ title: 'About Us' })
</script>
<template><h1 class="text-xl">About</h1></template>
`,
    })

    await build({
      root,
      base: '/docs/',
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files).toContain('index.html')
    expect(files).toContain('about.html')
    expect(files).toContain('assets/css/transitions.css')
    expect(files.some((f) => f.includes('(marketing)'))).toBe(false)

    const aboutHtml = fs.readFileSync(path.join(distDir, 'about.html'), 'utf-8')
    expect(aboutHtml).toContain('mkt-shell')
    expect(aboutHtml).toContain('<title>About Us</title>')
    expect(aboutHtml).toContain('/docs/assets/css/uno.css')
    expect(aboutHtml).toContain('/docs/assets/css/transitions.css')
  })

  it('throws a clear Chinese error when src/pages directory is missing', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/src\/pages\/index\.vue/)
  })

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

      const apiRouteHtml = await server.transformIndexHtml('/api/core', rawHtml)
      expect(apiRouteHtml).toContain('compilePage(options)')

      const playgroundHtml = await server.transformIndexHtml('/playground/', rawHtml)
      expect(playgroundHtml).toContain('/__vue-static/assets/js/pages/playground/index.js')

      const indexMod = await server.transformRequest('/__vue-static/assets/js/pages/index.js')
      expect(indexMod?.code).toContain('initCounter')

      const playgroundMod = await server.transformRequest(
        '/__vue-static/assets/js/pages/playground/index.js',
      )
      expect(playgroundMod?.code).toContain('initCounter')
      expect(playgroundMod?.code).toContain('initDemoBlock')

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
  })

  it('defaults Vite build and transform target to es2023 and allows overriding target', () => {
    const defaultPlugin = vueStatic()
    const configHook = defaultPlugin.config
    expect(typeof configHook).toBe('function')

    if (typeof configHook === 'function') {
      const defaultResult = configHook.call(
        {} as never,
        {},
        { command: 'build', mode: 'production' },
      )
      expect(defaultResult).toMatchObject({
        esbuild: { target: 'es2023' },
        build: { target: 'es2023', minify: false },
      })

      const customPlugin = vueStatic({ target: 'es2020' })
      const customHook = customPlugin.config
      if (typeof customHook === 'function') {
        const customResult = customHook.call(
          {} as never,
          {},
          { command: 'build', mode: 'production' },
        )
        expect(customResult).toMatchObject({
          esbuild: { target: 'es2020' },
          build: { target: 'es2020', minify: false },
        })
      }
    }
  })

  it('supports rootPrefix at depths 0/1/2 + explicit base, ESM import.meta in .paths.ts, shared batch CSS, and HTML entity escaping', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>P0/P1 Test</title></head><body></body></html>
`,
      'src/data/articles.json': JSON.stringify([
        { slug: 'alpha', title: 'Alpha' },
        { slug: 'beta', title: 'Beta' },
      ]),
      'src/pages/layout.vue': `<script>
const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <div class="shell" :data-prefix="rootPrefix"><slot /></div>
</template>
`,
      'src/pages/index.vue': `<template>
  <p>Zero <code>&lt;script&gt;</code> tags &amp; safe text</p>
</template>
`,
      'src/pages/docs/[slug].paths.ts': `import fs from 'node:fs'
import path from 'node:path'

export default function () {
  const fromDirname = path.resolve(import.meta.dirname, '../../data/articles.json')
  const items = JSON.parse(fs.readFileSync(fromDirname, 'utf-8')) as { slug: string; title: string }[]
  return items.map((item) => ({
    params: { slug: item.slug },
    props: { title: item.title, sourceUrl: import.meta.url },
    meta: { title: item.title },
  }))
}
`,
      'src/pages/docs/[slug].vue': `<script>
const { title, sourceUrl = '' } = defineProps<{ title: string; sourceUrl?: string }>()
</script>
<template>
  <article class="batch-doc" :data-url="sourceUrl"><h1>{{ title }}</h1></article>
</template>
<style scoped>
.batch-doc { padding: 1rem; }
</style>
`,
      'src/pages/a/b/deep.vue': `<template><main>Deep page</main></template>`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files).toContain('assets/css/components/docs-slug.css')
    expect(files).not.toContain('assets/css/pages/docs/alpha.css')
    expect(files).not.toContain('assets/css/pages/docs/beta.css')

    const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    expect(indexHtml).toContain('data-prefix="./"')
    expect(indexHtml).toContain('<code>&lt;script&gt;</code>')
    expect(indexHtml).toContain('&amp; safe text')

    const alphaHtml = fs.readFileSync(path.join(distDir, 'docs/alpha.html'), 'utf-8')
    expect(alphaHtml).toContain('data-prefix="../"')
    expect(alphaHtml).toContain('../assets/css/components/docs-slug.css')
    expect(alphaHtml).toContain('%5Bslug%5D.paths.ts')

    const deepHtml = fs.readFileSync(path.join(distDir, 'a/b/deep.html'), 'utf-8')
    expect(deepHtml).toContain('data-prefix="../../"')

    const baseOutDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-base-'))
    tempDirs.push(baseOutDir)
    await build({
      root,
      base: '/docs/',
      configFile: false,
      logLevel: 'silent',
      build: { outDir: baseOutDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const baseDeepHtml = fs.readFileSync(path.join(baseOutDir, 'a/b/deep.html'), 'utf-8')
    expect(baseDeepHtml).toContain('data-prefix="/docs/"')
  })

  it("handles $& / $$ / $` / $' safely in HTML injection, emits both default and namespace vendor exports, and rejects unsafe route params", () => {
    const shell = `<!doctype html><html lang="en"><head><title>Old</title></head><body></body></html>`
    const bodyWithDollars = `<pre>const re = s.replace(/x/g, '$& $$ $\` $\\'')</pre>`
    const injected = injectIntoHtmlShell(shell, {
      bodyHtml: bodyWithDollars,
      styleHrefs: ['./assets/css/uno.css'],
      scriptSrcs: [],
      meta: {
        title: 'Price $$ & $& Title',
        description: "Desc $' and $`",
      },
    })
    expect(injected).toContain(bodyWithDollars)
    expect(injected).toContain('<title>Price $$ &amp; $&amp; Title</title>')
    expect(injected).toContain(`content="Desc $' and $\`"`)

    const vendorEntry = createVendorEntrySource({
      pkgName: 'dayjs',
      fileName: 'dayjs.js',
      named: new Set(),
      hasDefault: true,
      hasNamespace: true,
    })
    expect(vendorEntry).toContain(`export { default } from "dayjs"`)
    expect(vendorEntry).toContain(`export * from "dayjs"`)

    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: '.' }, 'docs/[slug].vue'),
    ).toThrow(/不合法/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a\\b' }, 'docs/[slug].vue'),
    ).toThrow(/不合法/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'bad\0id' }, 'docs/[slug].vue'),
    ).toThrow(/不合法/)
  })

  it('supports cleanUrls: true emitting <route>/index.html with accurate rootPrefix, asset hrefs, and dev route matching', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Clean URLs</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<script>
const { currentPath = '/', rootPrefix = './' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()
</script>
<template>
  <div class="clean-shell" :data-path="currentPath" :data-prefix="rootPrefix"><slot /></div>
</template>
<style scoped>
.clean-shell { max-width: 960px; }
</style>
`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
      'src/pages/404.vue': `<template><main>Not Found</main></template>`,
      'src/pages/articles/index.vue': `<template><main>Articles List</main></template>`,
      'src/pages/articles/[number].paths.json': JSON.stringify([
        { params: { number: '123' }, props: { title: 'Post 123' }, meta: { title: 'Post 123' } },
      ]),
      'src/pages/articles/[number].vue': `<script>
const { title } = defineProps<{ title: string }>()
</script>
<template><article><h1>{{ title }}</h1></article></template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ cleanUrls: true })],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files).toContain('index.html')
    expect(files).toContain('404.html')
    expect(files).toContain('about/index.html')
    expect(files).not.toContain('about.html')
    expect(files).toContain('articles/index.html')
    expect(files).toContain('articles/123/index.html')
    expect(files).not.toContain('articles/123.html')

    const aboutHtml = fs.readFileSync(path.join(distDir, 'about/index.html'), 'utf-8')
    expect(aboutHtml).toContain('data-path="/about/"')
    expect(aboutHtml).toContain('data-prefix="../"')
    expect(aboutHtml).toContain('../assets/css/components/layout.css')

    const postHtml = fs.readFileSync(path.join(distDir, 'articles/123/index.html'), 'utf-8')
    expect(postHtml).toContain('data-path="/articles/123/"')
    expect(postHtml).toContain('data-prefix="../../"')
    expect(postHtml).toContain('../../assets/css/components/layout.css')

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ cleanUrls: true })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })
    try {
      const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      const devAbout = await server.transformIndexHtml('/about', rawHtml)
      expect(devAbout).toContain('data-path="/about/"')
      const devAboutSlash = await server.transformIndexHtml('/about/', rawHtml)
      expect(devAboutSlash).toContain('About')
      const devPost = await server.transformIndexHtml('/articles/123/', rawHtml)
      expect(devPost).toContain('Post 123')
    } finally {
      await server.close()
    }
  })

  it('bundles chained local .ts imports and @/ aliases in .paths.ts without leaving temp files', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Chained TS</title></head><body></body></html>
`,
      'src/data/prefix.ts': `export const SITE_PREFIX: string = 'Guide'\n`,
      'src/pages/guides/nested.ts': `import path from 'node:path'

export function formatLabel(name: string): string {
  return \`\${path.basename(import.meta.dirname)}:\${name.toUpperCase()}\`
}
`,
      'src/pages/guides/helper.ts': `import { SITE_PREFIX } from '@/data/prefix'
import { formatLabel } from './nested'

export interface GuideRecord {
  slug: string
  heading: string
}

export function loadGuides(): GuideRecord[] {
  return [
    { slug: 'chained', heading: \`\${SITE_PREFIX} - \${formatLabel('esbuild')}\` },
  ]
}
`,
      'src/pages/guides/[slug].paths.ts': `import { loadGuides } from './helper'

export default function () {
  return loadGuides().map((item) => ({
    params: { slug: item.slug },
    props: { heading: item.heading },
    meta: { title: item.heading },
  }))
}
`,
      'src/pages/guides/[slug].vue': `<script>
const { heading } = defineProps<{ heading: string }>()
</script>
<template>
  <article><h1>{{ heading }}</h1></article>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const guideHtml = fs.readFileSync(path.join(distDir, 'guides/chained.html'), 'utf-8')
    expect(guideHtml).toContain('<title>Guide - guides:ESBUILD</title>')
    expect(guideHtml).toContain('<h1>Guide - guides:ESBUILD</h1>')

    const allSrcFiles = listFilesRecursive(path.join(root, 'src'))
    expect(allSrcFiles.some((f) => f.includes('.vue-static-mod-'))).toBe(false)
  })

  it('emits staticFiles in build and serves them with inferred Content-Type in dev', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Static Files</title></head><body></body></html>
`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
    })

    const staticFiles = async () => [
      {
        fileName: 'rss.xml',
        content:
          '<?xml version="1.0" encoding="UTF-8"?><rss><channel><title>Feed</title></channel></rss>',
      },
      {
        fileName: '/assets/search-index.json',
        content: JSON.stringify([{ slug: 'intro', title: 'Intro' }]),
      },
      {
        fileName: 'robots.txt',
        content: new TextEncoder().encode('User-agent: *\nAllow: /\n'),
      },
    ]

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ staticFiles })],
    })

    const distDir = path.join(root, 'dist')
    expect(fs.readFileSync(path.join(distDir, 'rss.xml'), 'utf-8')).toContain('<title>Feed</title>')
    expect(fs.readFileSync(path.join(distDir, 'assets/search-index.json'), 'utf-8')).toContain(
      '"slug":"intro"',
    )
    expect(fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf-8')).toContain('User-agent: *')

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ staticFiles })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    const httpServer = http.createServer(server.middlewares)
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))

    try {
      const addr = httpServer.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const baseUrl = `http://127.0.0.1:${port}`

      const rssRes = await fetch(`${baseUrl}/rss.xml`)
      expect(rssRes.status).toBe(200)
      expect(rssRes.headers.get('content-type')).toBe('application/xml; charset=utf-8')
      expect(await rssRes.text()).toContain('<title>Feed</title>')

      const jsonRes = await fetch(`${baseUrl}/assets/search-index.json`)
      expect(jsonRes.status).toBe(200)
      expect(jsonRes.headers.get('content-type')).toBe('application/json; charset=utf-8')
      expect(await jsonRes.json()).toEqual([{ slug: 'intro', title: 'Intro' }])

      const txtRes = await fetch(`${baseUrl}/robots.txt`)
      expect(txtRes.status).toBe(200)
      expect(txtRes.headers.get('content-type')).toBe('text/plain; charset=utf-8')
      expect(await txtRes.text()).toContain('Allow: /')
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()))
      await server.close()
    }
  })

  it('strips <pre> inner code bodies during UnoCSS HTML extraction while keeping <pre class="...">', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>UnoCSS Pre Strip</title></head><body></body></html>
`,
      'src/pages/snippets/[slug].paths.json': JSON.stringify([
        {
          params: { slug: 'demo' },
          props: {
            codeHtml:
              '<pre class="bg-slate-900 text-slate-100"><code>&lt;div class="bg-fuchsia-950 text-lime-300"&gt;code example&lt;/div&gt;</code></pre>',
          },
          meta: { title: 'Code Snippet' },
        },
      ]),
      'src/pages/snippets/[slug].vue': `<script>
const { codeHtml } = defineProps<{ codeHtml: string }>()
</script>
<template>
  <main class="p-6"><div v-html="codeHtml"></div></main>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const unoCss = fs.readFileSync(path.join(root, 'dist/assets/css/uno.css'), 'utf-8')
    expect(unoCss).toContain('.bg-slate-900')
    expect(unoCss).toContain('.text-slate-100')
    expect(unoCss).not.toContain('.bg-fuchsia-950')
    expect(unoCss).not.toContain('.text-lime-300')
  })

  it('supports unoStrategy split (default) with 4-layer CSS order and shared mode', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Uno Strategy</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<template>
  <div class="shell flex"><slot /></div>
</template>
<style scoped>
.shell { min-height: 100vh; }
</style>
`,
      'src/pages/page-a.vue': `<template>
  <section class="hero flex bg-purple-700">Page A</section>
</template>
<style scoped>
.hero {
  backdrop-filter: blur(6px);
  background: crimson;
}
</style>
`,
      'src/pages/page-b.vue': `<template>
  <section class="flex">Page B</section>
</template>
`,
    })

    const webkitBackdropPlugin = {
      postcssPlugin: 'test-split-webkit-backdrop',
      Declaration(decl: { prop: string; value: string; cloneBefore: (o: object) => void }) {
        if (decl.prop === 'backdrop-filter') {
          decl.cloneBefore({ prop: '-webkit-backdrop-filter', value: decl.value })
        }
      },
    }

    const splitOut = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-uno-split-'))
    const sharedOut = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-uno-shared-'))
    tempDirs.push(splitOut, sharedOut)

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      css: { postcss: { plugins: [webkitBackdropPlugin] } },
      build: { outDir: splitOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()], safelist: ['bg-amber-500'] }), vueStatic()],
    })

    const splitFiles = listFilesRecursive(splitOut)
    expect(splitFiles).toContain('assets/css/uno.css')
    expect(splitFiles).toContain('assets/css/transitions.css')
    expect(splitFiles).toContain('assets/css/components/layout.css')
    expect(splitFiles).toContain('assets/css/pages/page-a.css')
    expect(splitFiles).not.toContain('assets/css/pages/page-b.css')

    const splitUno = fs.readFileSync(path.join(splitOut, 'assets/css/uno.css'), 'utf-8')
    expect(splitUno).toContain('.flex')
    expect(splitUno).toContain('.bg-amber-500')
    expect(splitUno).not.toContain('.bg-purple-700')

    const pageACss = fs.readFileSync(path.join(splitOut, 'assets/css/pages/page-a.css'), 'utf-8')
    expect(pageACss).toContain('.bg-purple-700')
    expect(pageACss).not.toContain('.bg-amber-500')
    expect(pageACss).toContain('-webkit-backdrop-filter: blur(6px)')
    expect(pageACss).toContain('background: crimson')
    expect(pageACss.indexOf('.bg-purple-700')).toBeLessThan(pageACss.indexOf('background: crimson'))

    const pageAHtml = fs.readFileSync(path.join(splitOut, 'page-a.html'), 'utf-8')
    const unoIdx = pageAHtml.indexOf('./assets/css/uno.css')
    const transIdx = pageAHtml.indexOf('./assets/css/transitions.css')
    const compIdx = pageAHtml.indexOf('./assets/css/components/layout.css')
    const pageIdx = pageAHtml.indexOf('./assets/css/pages/page-a.css')
    expect(unoIdx).toBeGreaterThan(-1)
    expect(transIdx).toBeGreaterThan(unoIdx)
    expect(compIdx).toBeGreaterThan(transIdx)
    expect(pageIdx).toBeGreaterThan(compIdx)

    const pageBHtml = fs.readFileSync(path.join(splitOut, 'page-b.html'), 'utf-8')
    expect(pageBHtml).toContain('./assets/css/uno.css')
    expect(pageBHtml).not.toContain('pages/page-b.css')
    expect(pageBHtml).not.toContain('pages/page-a.css')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: sharedOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ unoStrategy: 'shared' })],
    })

    const sharedUno = fs.readFileSync(path.join(sharedOut, 'assets/css/uno.css'), 'utf-8')
    expect(sharedUno).toContain('.flex')
    expect(sharedUno).toContain('.bg-purple-700')

    const sharedPageACss = fs.readFileSync(
      path.join(sharedOut, 'assets/css/pages/page-a.css'),
      'utf-8',
    )
    expect(sharedPageACss).not.toContain('.bg-purple-700')
    expect(sharedPageACss).toContain('background: crimson')
  })
})
