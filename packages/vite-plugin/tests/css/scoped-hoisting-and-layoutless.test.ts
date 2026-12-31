import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { isStrictlyScopedComponentCss } from '../../src/assets/css/segments.js'
import { vueStatic } from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('order-safe scoped component CSS hoisting and layout-less common prefix sharing', () => {
  it('classifies strictly scoped component CSS accurately via PostCSS without regex leaks', () => {
    expect(
      isStrictlyScopedComponentCss(`
        .btn[data-v-lu-btn] { color: #111; }
        .btn[data-v-lu-btn]:not(:disabled):hover { color: #000; }
        @media (min-width: 640px) {
          .btn[data-v-lu-btn] { padding: 8px; }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
      `),
    ).toBe(true)

    // Accepts :slotted() [data-v-<id>-s] and CSS nesting inside a scoped rule
    expect(
      isStrictlyScopedComponentCss(`
        .card[data-v-card] {
          padding: 12px;
          &:hover { opacity: 0.9; }
        }
        .slot-item[data-v-card-s] { margin: 0; }
      `),
    ).toBe(true)

    // Rejects unscoped global rules, :global(), :not([data-v-*]), :has(), mixed :is()/:where(), @layer, @import, keyframes-only, and mixed scopes
    expect(
      isStrictlyScopedComponentCss('.btn[data-v-a] { color: red; } .global { margin: 0; }'),
    ).toBe(false)
    expect(isStrictlyScopedComponentCss('.btn:not([data-v-a]) { color: red; }')).toBe(false)
    expect(isStrictlyScopedComponentCss('body:has(.modal[data-v-a]) { overflow: hidden; }')).toBe(
      false,
    )
    expect(isStrictlyScopedComponentCss(':is(.global, .local[data-v-a]) { color: red; }')).toBe(
      false,
    )
    expect(isStrictlyScopedComponentCss(':where(.global, .local[data-v-a]) { color: red; }')).toBe(
      false,
    )
    expect(isStrictlyScopedComponentCss(':is(.a[data-v-a], .b[data-v-a]) { color: red; }')).toBe(
      true,
    )
    expect(isStrictlyScopedComponentCss('@layer base { .btn[data-v-a] { color: red; } }')).toBe(
      false,
    )
    expect(
      isStrictlyScopedComponentCss('@import url("./x.css"); .btn[data-v-a] { color: red; }'),
    ).toBe(false)
    expect(isStrictlyScopedComponentCss('@keyframes spin { to { opacity: 1; } }')).toBe(false)
    expect(
      isStrictlyScopedComponentCss(
        '.a[data-v-one] { color: red; } .b[data-v-two] { color: blue; }',
      ),
    ).toBe(false)
  })

  it('hoists shared scoped component CSS appearing after per-page demos while keeping unscoped CSS in cascade order and <= 2 links per page', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Scoped Hoisting</title></head><body></body></html>`,
      'src/styles/base.css': `:root { --brand: #0ea5e9; }`,
      'src/components/DemoBlock.vue': `<template><div class="demo-block"><slot /></div></template>
<style scoped>.demo-block { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }</style>`,
      'src/components/Pager.vue': `<template><nav class="pager">Next</nav></template>
<style scoped>.pager { display: flex; justify-content: space-between; margin-top: 24px; }</style>`,
      'src/components/UnscopedLate.vue': `<template><div class="unscoped-late">Late</div></template>
<style>.unscoped-late { background: #fef3c7; }</style>`,
      'src/components/DemoAlpha.vue': `<template><div class="d-alpha">Alpha</div></template>
<style scoped>.d-alpha { color: #ef4444; }</style>`,
      'src/components/DemoBeta.vue': `<template><div class="d-beta">Beta</div></template>
<style scoped>.d-beta { color: #3b82f6; }</style>`,
      'src/components/DemoGamma.vue': `<template><div class="d-gamma">Gamma</div></template>
<style scoped>.d-gamma { color: #10b981; }</style>`,
      'src/pages/layout.vue': `<script setup lang="ts">
import '../styles/base.css'
</script>
<template><div class="shell"><slot /></div></template>
<style scoped>.shell { max-width: 1200px; }</style>`,
      'src/pages/guides/[slug].paths.json': JSON.stringify([
        { params: { slug: 'intro' }, props: { title: 'Intro' } },
      ]),
      'src/pages/guides/[slug].vue': `<script setup lang="ts">
import Pager from '../../components/Pager.vue'
const { title } = defineProps<{ title: string }>()
</script>
<template><article class="guide">{{ title }}<Pager /></article></template>
<style scoped>.guide { padding: 12px; }</style>`,
      'src/pages/components/[slug].paths.json': JSON.stringify([
        { params: { slug: 'alpha' }, props: { kind: 'alpha' } },
        { params: { slug: 'beta' }, props: { kind: 'beta' } },
        { params: { slug: 'gamma' }, props: { kind: 'gamma' } },
      ]),
      'src/pages/components/[slug].vue': `<script setup lang="ts">
import DemoAlpha from '../../components/DemoAlpha.vue'
import DemoBeta from '../../components/DemoBeta.vue'
import DemoGamma from '../../components/DemoGamma.vue'
import DemoBlock from '../../components/DemoBlock.vue'
import Pager from '../../components/Pager.vue'
import UnscopedLate from '../../components/UnscopedLate.vue'
const { kind } = defineProps<{ kind: 'alpha' | 'beta' | 'gamma' }>()
</script>
<template>
  <section>
    <DemoAlpha v-if="kind === 'alpha'" />
    <DemoBeta v-else-if="kind === 'beta'" />
    <DemoGamma v-else />
    <DemoBlock><UnscopedLate /></DemoBlock>
    <Pager />
  </section>
</template>`,
    })

    const outDir = createTempDir('vst-scoped-hoist-')
    await runBuild({
      root,
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]{8}\.css$/.test(f))
    expect(commonFile).toBeDefined()
    const commonCss = read(outDir, commonFile!)

    // Shared scoped components appearing AFTER per-page DemoAlpha/Beta/Gamma are hoisted into common
    expect(commonCss).toContain('.demo-block[data-v-demo-block]')
    expect(commonCss).toContain('.pager[data-v-pager]')
    // Unscoped component CSS and single-page demo CSS are NOT hoisted out of order
    expect(commonCss).not.toContain('.unscoped-late')
    expect(commonCss).not.toContain('.d-alpha')
    expect(commonCss).not.toContain('.d-beta')
    expect(commonCss).not.toContain('.d-gamma')

    // Per-page component CSS files contain only their unique demo + unscoped late CSS (no DemoBlock/Pager duplication)
    const compPageCssFiles = files.filter((f) => f.startsWith('assets/css/pages/components/'))
    expect(compPageCssFiles).toHaveLength(3)
    for (const rel of compPageCssFiles) {
      const css = read(outDir, rel)
      expect(css).not.toContain('.demo-block[data-v-demo-block]')
      expect(css).not.toContain('.pager[data-v-pager]')
      expect(css).toContain('.unscoped-late')
    }

    for (const htmlRel of files.filter((f) => f.endsWith('.html'))) {
      expect(read(outDir, htmlRel).match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
    }
  }, 30_000)

  it('allows layout-less pages to share the common base prefix without duplicating it into common-2', async () => {
    const heavyBase = Array.from(
      { length: 180 },
      (_, i) => `:root { --base-tok-${i}: #${String(200000 + i).slice(0, 6)}; }`,
    ).join('\n')
    const smallArticle = `.article-body { line-height: 1.8; max-width: 72ch; }`

    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Shared Base</title></head><body></body></html>`,
      'src/styles/base.css': heavyBase,
      'src/styles/article.css': smallArticle,
      'src/pages/docs/layout.vue': `<script setup lang="ts">
import '../../styles/base.css'
import '../../styles/article.css'
</script>
<template><div class="docs-wrap"><slot /></div></template>`,
      'src/pages/docs/a.vue': `<template><article class="doc-a">A</article></template>
<style scoped>.doc-a { color: #111; }</style>`,
      'src/pages/docs/b.vue': `<template><article class="doc-b">B</article></template>
<style scoped>.doc-b { color: #222; }</style>`,
      // Layout-less pages sharing the same heavy base.css prefix
      'src/pages/index.vue': `<script setup lang="ts">
import '../styles/base.css'
</script>
<template><main class="landing">Landing</main></template>
<style scoped>.landing { padding: 48px; }</style>`,
      'src/pages/playground.vue': `<script setup lang="ts">
import '../styles/base.css'
</script>
<template><main class="pg">Playground</main></template>
<style scoped>.pg { padding: 24px; }</style>`,
    })

    const outDir = createTempDir('vst-layoutless-base-')
    await runBuild({
      root,
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    const commonFiles = files.filter((f) =>
      /^assets\/css\/common(?:-\d+)?-[a-f0-9]{8}\.css$/.test(f),
    )
    expect(commonFiles).toHaveLength(1)
    const commonCss = read(outDir, commonFiles[0]!)
    expect(commonCss).toContain('--base-tok-0')

    // Neither layout-less page CSS nor docs page CSS duplicates heavy base.css
    const findPageCss = (stem: string) =>
      files.find((f) => new RegExp(`^assets/css/pages/${stem}-[a-f0-9]{8}\\.css$`).test(f))
    for (const stem of ['index', 'playground', 'docs/a', 'docs/b']) {
      const pageCss = findPageCss(stem)
      expect(pageCss, `missing ${stem} css`).toBeDefined()
      expect(read(outDir, pageCss!)).not.toContain('--base-tok-0')
    }
    expect(read(outDir, findPageCss('docs/a')!)).toContain('.article-body')
    expect(read(outDir, findPageCss('index')!)).not.toContain('.article-body')

    for (const htmlRel of files.filter((f) => f.endsWith('.html'))) {
      expect(read(outDir, htmlRel).match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
    }
  }, 30_000)
})
