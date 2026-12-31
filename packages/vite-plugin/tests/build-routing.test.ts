import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { collectTransitiveJsPreloads } from '../src/assets/post-process.js'
import { injectIntoHtmlShell } from '../src/html.js'
import { vueStatic } from '../src/index.js'
import { createTempTracker, listFilesRecursive } from './helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static cleanUrls, chained TS modules, and staticFiles', () => {
  it('supports cleanUrls: true emitting <route>/index.html with accurate rootPrefix, asset hrefs, and dev route matching', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="zh-CN"><head><title>Clean URLs</title></head><body></body></html>`,
      'src/pages/layout.vue': `<script setup lang="ts">
const { currentPath = '/', rootPrefix = './' } = defineProps<{ currentPath?: string; rootPrefix?: string }>()
</script>
<template><div class="clean-shell" :data-path="currentPath" :data-prefix="rootPrefix"><slot /></div></template>
<style scoped>.clean-shell { max-width: 960px; }</style>`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
      'src/pages/404.vue': `<template><main>Not Found</main></template>`,
      'src/pages/articles/index.vue': `<template><main>Articles List</main></template>`,
      'src/pages/articles/[number].paths.json': JSON.stringify([
        { params: { number: '123' }, props: { title: 'Post 123' }, meta: { title: 'Post 123' } },
      ]),
      'src/pages/articles/[number].vue': `<script setup lang="ts">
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

    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    expect(commonFile).toBeDefined()
    expect(fs.readFileSync(path.join(distDir, commonFile!), 'utf-8')).toContain('.clean-shell')

    const aboutHtml = fs.readFileSync(path.join(distDir, 'about/index.html'), 'utf-8')
    expect(aboutHtml).toContain('data-path="/about/"')
    expect(aboutHtml).toContain('data-prefix="../"')
    expect(aboutHtml).toContain(`../${commonFile}`)

    const postHtml = fs.readFileSync(path.join(distDir, 'articles/123/index.html'), 'utf-8')
    expect(postHtml).toContain('data-path="/articles/123/"')
    expect(postHtml).toContain('data-prefix="../../"')
    expect(postHtml).toContain(`../../${commonFile}`)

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
      'index.html': `<!doctype html><html lang="zh-CN"><head><title>Chained TS</title></head><body></body></html>`,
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
      'src/pages/guides/[slug].vue': `<script setup lang="ts">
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

  it('emits src/pages/**/*.ts file endpoints and options.files in build and serves them with inferred Content-Type in dev', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="zh-CN"><head><title>Static Files</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/rss.xml.ts': `export default () =>
  '<?xml version="1.0" encoding="UTF-8"?><rss><channel><title>Feed</title></channel></rss>'
`,
      'src/pages/bundle.ts': `export default async () => ({
  'docs/intro.md': '# Intro\\n\\nHello markdown.\\n',
})
`,
    })

    const files = async () => ({
      '/assets/search-index.json': JSON.stringify([{ slug: 'intro', title: 'Intro' }]),
      'robots.txt': new TextEncoder().encode('User-agent: *\nAllow: /\n'),
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ files })],
    })

    const distDir = path.join(root, 'dist')
    expect(fs.readFileSync(path.join(distDir, 'rss.xml'), 'utf-8')).toContain('<title>Feed</title>')
    expect(fs.readFileSync(path.join(distDir, 'assets/search-index.json'), 'utf-8')).toContain(
      '"slug":"intro"',
    )
    expect(fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf-8')).toContain('User-agent: *')
    expect(fs.readFileSync(path.join(distDir, 'docs/intro.md'), 'utf-8')).toContain('# Intro')

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ files })],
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

      const mdRes = await fetch(`${baseUrl}/docs/intro.md`)
      expect(mdRes.status).toBe(200)
      expect(mdRes.headers.get('content-type')).toBe('text/markdown; charset=utf-8')
      expect(await mdRes.text()).toContain('# Intro')
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()))
      await server.close()
    }
  })

  it('collects transitive JS preloads across components + vendor and injects modulepreload right after stylesheets', () => {
    const scripts = new Map<string, string>([
      [
        'assets/js/pages/docs/demo.js',
        `import { a } from '../../components/layout.js'\nimport { b } from '../../components/demo.js'\n`,
      ],
      ['assets/js/components/layout.js', `import { c } from './theme.js'\n`],
      ['assets/js/components/theme.js', `import './layout.js'\n`],
      [
        'assets/js/components/demo.js',
        `import { c } from './theme.js'\nimport { debounce } from '../vendor/lodash-es.js'\n`,
      ],
    ])
    const preloads = collectTransitiveJsPreloads(
      ['assets/js/pages/docs/demo.js'],
      scripts,
      new Set(['assets/js/vendor/lodash-es.js']),
    )
    expect(preloads).toEqual([
      'assets/js/components/layout.js',
      'assets/js/components/demo.js',
      'assets/js/components/theme.js',
      'assets/js/vendor/lodash-es.js',
    ])
    expect(collectTransitiveJsPreloads([], scripts)).toEqual([])

    const html = injectIntoHtmlShell(
      `<!doctype html><html><head><title>Preload</title></head><body></body></html>`,
      {
        bodyHtml: '<main>Hi</main>',
        styleHrefs: ['/base/assets/css/uno.css'],
        modulePreloadHrefs: [
          '/base/assets/js/components/layout.js',
          '/base/assets/js/components/layout.js',
        ],
        scriptSrcs: ['/base/assets/js/pages/docs/demo.js'],
        speculationRules: true,
      },
    )
    const cssIdx = html.indexOf('<link rel="stylesheet" href="/base/assets/css/uno.css" />')
    const preloadIdx = html.indexOf(
      '<link rel="modulepreload" href="/base/assets/js/components/layout.js" />',
    )
    const specIdx = html.indexOf('<script type="speculationrules">')
    expect(cssIdx).toBeGreaterThan(-1)
    expect(preloadIdx).toBeGreaterThan(cssIdx)
    expect(specIdx).toBeGreaterThan(preloadIdx)
    expect(html.match(/rel="modulepreload"/g)?.length).toBe(1)
  })

  it('resolves relative/custom Vite resolve.alias (in .vue and .paths.ts) and source .vue packages from node_modules', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'alias-and-pkg-test', type: 'module' }),
      'index.html': `<!doctype html><html><head><title>Alias & UI</title></head><body></body></html>`,
      'ui-kit/LocalBadge.vue': `<script setup lang="ts">
const { text } = defineProps<{ text: string }>()
</script>
<template>
  <span class="local-badge">{{ text }}</span>
</template>
<style scoped>
.local-badge { font-weight: 600; }
</style>
`,
      'shared-data/entries.ts': `export const entries = [{ slug: 'hello', title: '路径别名数据' }]\n`,
      'node_modules/@demo/static-ui/package.json': JSON.stringify({
        name: '@demo/static-ui',
        type: 'module',
        exports: { './Card.vue': './Card.vue' },
      }),
      'node_modules/@demo/static-ui/Card.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <article class="pkg-card"><h2>{{ title }}</h2><slot /></article>
</template>
<style scoped>
.pkg-card { border: 1px solid #cbd5e1; }
</style>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import LocalBadge from '#ui/LocalBadge.vue'
import PkgCard from '@demo/static-ui/Card.vue'
</script>
<template>
  <PkgCard title="来自源码包">
    <LocalBadge text="来自相对路径别名" />
  </PkgCard>
</template>
`,
      'src/pages/items/[slug].paths.ts': `import { entries } from '#data/entries'
export default function () {
  return entries.map((item) => ({ params: { slug: item.slug }, props: { title: item.title } }))
}
`,
      'src/pages/items/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><main>{{ title }}</main></template>
`,
    })

    const outDir = createTempDir('vst-alias-pkg-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: {
        alias: {
          '#ui': './ui-kit',
          '#data': './shared-data',
        },
      },
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    const files = listFilesRecursive(outDir)
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    const indexCssFile = files.find((f) => /^assets\/css\/pages\/index-[a-f0-9]+\.css$/.test(f))
    expect(indexCssFile).toBeDefined()
    expect(files).toContain('items/hello.html')
    const indexCss = fs.readFileSync(path.join(outDir, indexCssFile!), 'utf-8')
    expect(indexCss).toContain('.local-badge[data-v-local-badge]')
    expect(indexCss).toContain('.pkg-card[data-v-card]')

    const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    expect(html).toContain('来自源码包')
    expect(html).toContain('来自相对路径别名')
    expect(html).not.toContain('<script type="module"')
    expect(fs.readFileSync(path.join(outDir, 'items/hello.html'), 'utf-8')).toContain(
      '路径别名数据',
    )
  })

  it('strips non-root Vite base in dev middleware and transformIndexHtml without falling back to 404.vue', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Sub Base</title></head><body></body></html>`,
      'src/pages/404.vue': `<template><main>Custom 404</main></template>`,
      'src/pages/index.vue': `<template><main>Sub Home</main></template>`,
      'src/pages/about.vue': `<template><main>Sub About</main></template>`,
    })
    const server = await createServer({
      root,
      base: '/sub/',
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ files: { 'robots.txt': 'User-agent: *\nAllow: /sub/\n' } })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })
    const httpServer = http.createServer(server.middlewares)
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
    try {
      const addr = httpServer.address()
      const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
      const homeHtml = await (await fetch(`${baseUrl}/sub/`)).text()
      expect(homeHtml).toContain('Sub Home')
      expect(homeHtml).not.toContain('Custom 404')
      const aboutHtml = await (await fetch(`${baseUrl}/sub/about`)).text()
      expect(aboutHtml).toContain('Sub About')
      expect(aboutHtml).not.toContain('Custom 404')
      const robotsRes = await fetch(`${baseUrl}/sub/robots.txt`)
      expect(robotsRes.status).toBe(200)
      expect(await robotsRes.text()).toContain('Allow: /sub/')
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()))
      await server.close()
    }
  })
})
