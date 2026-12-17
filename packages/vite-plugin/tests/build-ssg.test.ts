import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { vueStatic } from '../src/index.js'
import { createTempTracker, listFilesRecursive } from './helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static SSG pages, batch routes, and layouts', () => {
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
      'src/components/BadgeCard.vue': `<script setup lang="ts">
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
      'src/pages/index.vue': `<script setup lang="ts">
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
    expect(html).not.toContain('modulepreload')
    expect(html).not.toContain('<!--[-->')
  })

  it('batch-renders [slug].vue with .paths.json and .paths.ts, inherits layouts, merges meta, and emits zero JS', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Batch Demo</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<script setup lang="ts">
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
      'src/pages/posts/[slug].vue': `<script setup lang="ts">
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
      'src/pages/notes/[id].vue': `<script setup lang="ts">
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
    expect(postHtml).not.toContain('<script type="module"')
    expect(postHtml).toContain('<script type="speculationrules">')

    const postPageCss = fs.readFileSync(
      path.join(distDir, 'assets/css/pages/posts/hello-json.css'),
      'utf-8',
    )
    expect(postPageCss).toContain('.text-rose-600')
  })

  it('throws clear Chinese errors when companion .paths or src/pages directory is missing', async () => {
    const missingPathsRoot = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
      'src/pages/docs/[slug].vue': `<template><main>Missing paths</main></template>`,
    })

    await expect(
      build({
        root: missingPathsRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/缺少配套的路径数据文件/)

    const missingPagesRoot = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
    })

    await expect(
      build({
        root: missingPagesRoot,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/src\/pages\/index\.vue/)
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
      'src/pages/(marketing)/index.vue': `<script setup lang="ts">
definePageMeta({ title: 'Marketing Home' })
</script>
<template><h1 class="text-xl">Landing</h1></template>
`,
      'src/pages/(marketing)/about.vue': `<script setup lang="ts">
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

  it('supports rootPrefix at depths 0/1/2 + explicit base, ESM import.meta in .paths.ts, shared batch CSS, and HTML entity escaping', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>P0/P1 Test</title></head><body></body></html>
`,
      'src/data/articles.json': JSON.stringify([
        { slug: 'alpha', title: 'Alpha' },
        { slug: 'beta', title: 'Beta' },
      ]),
      'src/pages/layout.vue': `<script setup lang="ts">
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
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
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

    const baseOutDir = createTempDir('vue-static-base-')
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

  it('emits valid Speculation Rules on multi-page layout builds and omits them when navigation is false', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en"><head><title>Prerender Test</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<template><div class="shell"><slot /></div></template>`,
      'src/pages/index.vue': `<template><main><a href="./about.html">About</a></main></template>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
    })

    const enabledOut = createTempDir('vst-spec-on-')
    const disabledOut = createTempDir('vst-spec-off-')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: enabledOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    const enabledHtml = fs.readFileSync(path.join(enabledOut, 'index.html'), 'utf-8')
    const transitionsCss = fs.readFileSync(
      path.join(enabledOut, 'assets/css/transitions.css'),
      'utf-8',
    )
    expect(transitionsCss).toContain('animation-duration: 120ms')
    const match = /<script type="speculationrules">([\s\S]*?)<\/script>/.exec(enabledHtml)
    expect(match).not.toBeNull()
    const rules = JSON.parse(match?.[1] ?? '{}') as { prefetch?: unknown[]; prerender?: unknown[] }
    expect(rules.prefetch).toEqual([
      { where: { selector_matches: 'a[data-prefetch="eager"]' }, eagerness: 'eager' },
    ])
    expect(rules.prerender).toEqual([
      {
        where: {
          and: [{ href_matches: '/*' }, { not: { selector_matches: '[data-no-prerender]' } }],
        },
        eagerness: 'moderate',
      },
      {
        where: { selector_matches: 'a[data-prerender="eager"]' },
        eagerness: 'eager',
      },
    ])

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: disabledOut, emptyOutDir: true },
      plugins: [vueStatic({ navigation: false })],
    })

    expect(listFilesRecursive(disabledOut)).not.toContain('assets/css/transitions.css')
    const disabledHtml = fs.readFileSync(path.join(disabledOut, 'index.html'), 'utf-8')
    expect(disabledHtml).not.toContain('<script')
  })
})
