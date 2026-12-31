import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { rebaseRelativeJsImports } from '../src/assets/post-process.js'
import { rewriteVendorImportsToBare } from '../src/assets/vendor.js'
import { vueStatic } from '../src/index.js'
import { createTempTracker, listFilesRecursive } from './helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const readFile = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (
  root: string,
  opts: {
    base?: string
    outDir?: string
    uno?: boolean
    plugin?: Parameters<typeof vueStatic>[0]
  } = {},
) =>
  build({
    root,
    ...(opts.base ? { base: opts.base } : {}),
    configFile: false,
    logLevel: 'silent',
    ...(opts.outDir ? { build: { outDir: opts.outDir, emptyOutDir: true } } : {}),
    plugins: [...(opts.uno ? [UnoCSS({ presets: [presetWind3()] })] : []), vueStatic(opts.plugin)],
  })

afterEach(cleanup)

describe('vite-plugin-vue-static SSG pages, batch routes, and layouts', () => {
  it('builds a single-page src/pages/index.vue under assets/css/ with zero JS and zero transitions.css', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>Default</title></head><body></body></html>`,
      'src/data/items.json': JSON.stringify([
        { title: 'Alpha', desc: 'First static item' },
        { title: 'Beta', desc: 'Second static item' },
      ]),
      'src/data/meta.ts': `export const pageTitle: string = 'Pure Static Showcase'\n`,
      'src/components/BadgeCard.vue': `<script setup lang="ts">
const { title, desc = '' } = defineProps<{ title: string; desc?: string }>()
</script>
<template>
  <article class="badge-card p-4 rounded-lg bg-white">
    <h2 class="text-lg font-bold">{{ title }}</h2>
    <p class="text-sm text-slate-600">{{ desc }}</p>
  </article>
</template>
<style scoped>.badge-card { border: 1px solid #e2e8f0; }</style>`,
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

    await runBuild(root, { uno: true })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    expect(files.some((f) => /^assets\/css\/(?:transitions|uno|components\/)/.test(f))).toBe(false)
    const indexCssFile = files.find((f) => /^assets\/css\/pages\/index-[a-f0-9]+\.css$/.test(f))
    expect(files).toContain('index.html')
    expect(indexCssFile).toBeDefined()

    const pageCss = readFile(distDir, indexCssFile!)
    expect(pageCss).toContain('.badge-card[data-v-badge-card]')
    expect(pageCss).toContain('.max-w-3xl')

    const html = readFile(distDir, 'index.html')
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('<title>Pure Static Page</title>')
    expect(html).toContain(`./${indexCssFile}`)
    expect(html.match(/rel="stylesheet"/g)?.length).toBe(1)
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

    await runBuild(root, { uno: true })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    expect(files).toContain('posts/hello-json.html')
    expect(files).toContain('notes/first-note.html')
    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    expect(commonFile).toBeDefined()

    const postHtml = readFile(distDir, 'posts/hello-json.html')
    expect(postHtml).toContain('<title>Hello JSON Post</title>')
    expect(postHtml).toContain('<header>Hello JSON Post</header>')
    expect(postHtml).toContain(`../${commonFile}`)
    expect(postHtml).not.toContain('<script type="module"')
    expect(postHtml).toContain('<script type="speculationrules">')

    const commonCss = readFile(distDir, commonFile!)
    expect(commonCss).toContain('.text-rose-600')
    expect(commonCss).toContain('@view-transition')
  })

  it('throws clear English errors when companion .paths or src/pages directory is missing', async () => {
    const missingPathsRoot = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
      'src/pages/docs/[slug].vue': `<template><main>Missing paths</main></template>`,
    })
    await expect(runBuild(missingPathsRoot)).rejects.toThrow(/missing a companion paths file/)

    const missingPagesRoot = createTempProject({
      'index.html': `<!doctype html><html><head></head><body></body></html>`,
    })
    await expect(runBuild(missingPagesRoot)).rejects.toThrow(/src\/pages\/index\.vue/)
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

    await runBuild(root, { base: '/docs/', uno: true })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    expect(files).toContain('index.html')
    expect(files).toContain('about.html')
    expect(commonFile).toBeDefined()
    expect(files.some((f) => f.includes('(marketing)'))).toBe(false)

    const aboutHtml = readFile(distDir, 'about.html')
    expect(aboutHtml).toContain('mkt-shell')
    expect(aboutHtml).toContain('<title>About Us</title>')
    expect(aboutHtml).toContain(`/docs/${commonFile}`)
    expect(readFile(distDir, commonFile!)).toContain('.mkt-shell[data-v-marketing-layout]')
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

    await runBuild(root)

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)

    const docsSlugCss = files.find((f) => /^assets\/css\/pages\/docs-slug-[a-f0-9]+\.css$/.test(f))
    expect(docsSlugCss).toBeDefined()
    expect(files.some((f) => f.startsWith('assets/css/components/docs-slug'))).toBe(false)
    expect(files.some((f) => f.startsWith('assets/css/pages/docs/alpha'))).toBe(false)
    expect(files.some((f) => f.startsWith('assets/css/pages/docs/beta'))).toBe(false)

    const indexHtml = readFile(distDir, 'index.html')
    expect(indexHtml).toContain('data-prefix="./"')
    expect(indexHtml).toContain('<code>&lt;script&gt;</code>')
    expect(indexHtml).toContain('&amp; safe text')

    const alphaHtml = readFile(distDir, 'docs/alpha.html')
    expect(alphaHtml).toContain('data-prefix="../"')
    expect(alphaHtml).toContain(`../${docsSlugCss}`)
    expect(alphaHtml).toMatch(/(?:\[slug\]|%5Bslug%5D)\.paths\.ts/)

    expect(readFile(distDir, 'a/b/deep.html')).toContain('data-prefix="../../"')

    const baseOutDir = createTempDir('vue-static-base-')
    await runBuild(root, { base: '/docs/', outDir: baseOutDir })
    expect(readFile(baseOutDir, 'a/b/deep.html')).toContain('data-prefix="/docs/"')
  })

  it('auto-enables View Transitions + Speculation Rules for multi-page sites (even without layout) and omits them when navigation is false', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="en"><head><title>Prerender Test</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><main><a href="./about.html">About</a></main></template>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
    })
    const enabledOut = createTempDir('vst-spec-on-')
    const disabledOut = createTempDir('vst-spec-off-')
    await runBuild(root, { outDir: enabledOut })

    const enabledFiles = listFilesRecursive(enabledOut)
    const commonFile = enabledFiles.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    expect(commonFile).toBeDefined()
    const enabledHtml = readFile(enabledOut, 'index.html')
    expect(readFile(enabledOut, commonFile!)).toContain('animation-duration:.12s')
    const match = /<script type="speculationrules">([\s\S]*?)<\/script>/.exec(enabledHtml)
    expect(match).not.toBeNull()
    const rules = JSON.parse(match?.[1] ?? '{}') as { prefetch?: unknown[]; prerender?: unknown[] }
    expect(rules.prefetch).toEqual([
      { where: { selector_matches: 'a[data-prefetch="eager"]' }, eagerness: 'eager' },
    ])
    const nonHtmlExcludes = ['.txt', '.md', '.json', '.xml', '.pdf', '.zip'].map((ext) => ({
      not: { href_matches: `/*${ext}` },
    }))
    expect(rules.prerender).toEqual([
      {
        where: {
          and: [
            { href_matches: '/*' },
            ...nonHtmlExcludes,
            { not: { selector_matches: '[data-no-prerender], [download], [target]' } },
          ],
        },
        eagerness: 'moderate',
      },
      {
        where: { selector_matches: 'a[data-prerender="eager"]' },
        eagerness: 'eager',
      },
    ])

    await runBuild(root, { outDir: disabledOut, plugin: { navigation: false } })

    expect(listFilesRecursive(disabledOut).some((f) => f.includes('transitions'))).toBe(false)
    expect(readFile(disabledOut, 'index.html')).not.toContain('<script')
  })

  it('builds side-effect bare imports cleanly and rewrites/rebases AST imports without matching strings or comments', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'side-effect-pkg-test', type: 'module' }),
      'index.html': `<!doctype html><html><head><title>Side Effect</title></head><body></body></html>`,
      'node_modules/side-effect-pkg/package.json': JSON.stringify({
        name: 'side-effect-pkg',
        type: 'module',
        main: './index.js',
      }),
      'node_modules/side-effect-pkg/index.js': `globalThis.__SIDE_EFFECT_RAN__ = true\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import 'side-effect-pkg'
const label = ref("import '../vendor/fake-string.js'")
function touch() {
  // import '../vendor/fake-comment.js'
  label.value = "import '../vendor/fake-string.js'"
}
</script>
<template><button @click="touch">{{ label }}</button></template>
`,
    })
    await runBuild(root)
    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    const vendorFile = files.find((f) =>
      /^assets\/js\/vendor\/(?:side-effect-pkg|vendor-shared)-[\w-]+\.js$/.test(f),
    )
    const pageJsFile = files.find((f) => /^assets\/js\/pages\/index-[\w-]+\.js$/.test(f))
    expect(vendorFile).toBeDefined()
    expect(pageJsFile).toBeDefined()
    expect(readFile(distDir, vendorFile!)).toContain('__SIDE_EFFECT_RAN__')
    const pageJs = readFile(distDir, pageJsFile!)
    expect(pageJs).toContain(`../vendor/${path.posix.basename(vendorFile!)}`)
    expect(pageJs).toContain("import '../vendor/fake-string.js'")
    expect(readFile(distDir, 'index.html')).toContain(`rel="modulepreload" href="./${vendorFile}"`)

    const sample = `// import '../vendor/ignored.js'\nimport '../../vendor/side-effect-pkg.js'\nimport {\n  a,\n} from '../../components/shared.js'\nconst s = "import './not-rebased.js'"\n`
    const bare = rewriteVendorImportsToBare(sample, ['side-effect-pkg'])
    expect(bare).toContain(`import 'side-effect-pkg'`)
    expect(bare).toContain(`// import '../vendor/ignored.js'`)
    const rebased = rebaseRelativeJsImports(
      sample,
      'assets/js/pages/docs/a.js',
      'assets/js/pages/b.js',
    )
    expect(rebased).toContain(`import '../vendor/side-effect-pkg.js'`)
    expect(rebased).toContain(`from '../components/shared.js'`)
    expect(rebased).toContain(`"import './not-rebased.js'"`)
  })
})
