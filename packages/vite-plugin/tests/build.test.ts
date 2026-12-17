import fs from 'node:fs'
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
    expect(postHtml).not.toContain('<script')

    const unoCss = fs.readFileSync(path.join(distDir, 'assets/css/uno.css'), 'utf-8')
    expect(unoCss).toContain('.text-rose-600')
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
      plugins: [UnoCSS({ presets: [presetWind3({ dark: 'class' })] }), vueStatic()],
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
    expect(files).toContain('assets/js/components/counter.js')
    expect(files).toContain('assets/js/vendor/lodash-es.js')
    expect(files).not.toContain('assets/js/components/feature-card.js')
    expect(files).not.toContain('assets/js/components/section-card.js')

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
    expect(homeHtml).toContain('class="shiki')
    expect(homeHtml).toContain('--shiki-light:')
    expect(homeHtml).toContain('--shiki-dark:')
    // On-demand data-v-*: <path> inside ThemeToggle SVG should NOT carry data-v-theme-toggle
    expect(homeHtml).not.toMatch(/<path\b[^>]*data-v-theme-toggle/)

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
    expect(demoBlockJs).not.toMatch(/\\u[0-9a-fA-F]{4}/)

    const docsSlugJs = fs.readFileSync(path.join(outDir, 'assets/js/pages/docs-slug.js'), 'utf-8')
    expect(docsSlugJs).toContain('../components/docs-layout.js')
    expect(docsSlugJs).toContain('../components/layout.js')

    const unoCss = fs.readFileSync(path.join(outDir, 'assets/css/uno.css'), 'utf-8')
    expect(unoCss).toContain('.bg-violet-50')
    expect(unoCss).toContain('.dark .dark\\:')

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
})
