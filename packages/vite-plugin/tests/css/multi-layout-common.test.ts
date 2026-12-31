import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { vueStatic } from '../../src/index.js'
import { resolveBucketOutputFileName } from '../../src/assets/css/bundle.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('multi-layout prefix-group common CSS splitting', () => {
  it('extracts full (site)/layout.vue CSS into common-[hash].css without truncation from standalone minimal-*.vue benchmark pages (65 + 2 topology)', async () => {
    const guideEntries = Array.from({ length: 10 }, (_, i) => ({
      params: { slug: `guide-${i + 1}` },
      props: { title: `Guide ${i + 1}` },
    }))
    const compEntries = Array.from({ length: 54 }, (_, i) => ({
      params: { slug: `comp-${i + 1}` },
      props: { title: `Component ${i + 1}` },
    }))

    const heavyTokensCss = Array.from(
      { length: 120 },
      (_, i) => `:root { --lu-token-${i}: #${String(100000 + i).slice(0, 6)}; }`,
    ).join('\n')
    const heavyProseCss = Array.from(
      { length: 120 },
      (_, i) => `.prose-rule-${i} { line-height: 1.6; margin-bottom: ${i % 16}px; }`,
    ).join('\n')

    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Component Docs</title></head><body></body></html>`,
      'src/styles/tokens.css': heavyTokensCss,
      'src/styles/prose.css': heavyProseCss,
      'src/components/LuConfig.vue': `<template><div class="lu-cfg"><slot /></div></template>
<style scoped>.lu-cfg { min-height: 100vh; }</style>`,
      'src/components/LuButton.vue': `<script setup lang="ts">
import '../styles/tokens.css'
</script>
<template><button class="lu-btn"><slot /></button></template>
<style scoped>.lu-btn { padding: 6px 12px; }</style>`,
      'src/components/LuPagination.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import '../styles/tokens.css'
const page = ref(1)
function next() { page.value++ }
</script>
<template><button class="lu-pager" @click="next">{{ page }}</button></template>
<style scoped>.lu-pager { display: inline-flex; }</style>`,
      'src/components/SiteHeader.vue': `<template><header class="site-hdr">Docs</header></template>
<style scoped>.site-hdr { height: 56px; border-bottom: 1px solid #eee; }</style>`,
      'src/pages/(site)/layout.vue': `<script setup lang="ts">
import '../../styles/tokens.css'
import '../../styles/prose.css'
import LuConfig from '../../components/LuConfig.vue'
import LuButton from '../../components/LuButton.vue'
import SiteHeader from '../../components/SiteHeader.vue'
</script>
<template><LuConfig><SiteHeader /><LuButton>CTA</LuButton><main><slot /></main></LuConfig></template>
<style scoped>.site-layout-main { max-width: 1280px; }</style>`,
      'src/pages/(site)/index.vue': `<template><section class="home-hero">Overview</section></template>
<style scoped>.home-hero { padding: 24px; }</style>`,
      'src/pages/(site)/guide/[slug].paths.json': JSON.stringify(guideEntries),
      'src/pages/(site)/guide/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><article class="guide-doc">{{ title }}</article></template>
<style scoped>.guide-doc { padding: 16px; }</style>`,
      'src/pages/(site)/components/[slug].paths.json': JSON.stringify(compEntries),
      'src/pages/(site)/components/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><article class="comp-doc">{{ title }}</article></template>
<style scoped>.comp-doc { padding: 20px; }</style>`,
      'src/pages/minimal-button.vue': `<script setup lang="ts">
import LuButton from '../components/LuButton.vue'
</script>
<template><main class="min-btn"><LuButton>Zero JS</LuButton></main></template>
<style scoped>.min-btn { margin: 32px; }</style>`,
      'src/pages/minimal-pagination.vue': `<script setup lang="ts">
import LuPagination from '../components/LuPagination.vue'
</script>
<template><main class="min-pager"><LuPagination /></main></template>
<style scoped>.min-pager { margin: 32px; }</style>`,
    })

    const outDir = createTempDir('vst-css-65-plus-2-')
    await runBuild({
      root,
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    // Primary layout group (65 pages) gets full common-[hash].css (tokens + prose + layout + components)
    const primaryCommon = files.find((f) => /^assets\/css\/common-[a-f0-9]{8}\.css$/.test(f))
    expect(primaryCommon).toBeDefined()
    const primaryCss = read(outDir, primaryCommon!)
    expect(Buffer.byteLength(primaryCss, 'utf-8')).toBeGreaterThan(4000)
    expect(primaryCss).toContain('--lu-token-0')
    expect(primaryCss).toContain('.prose-rule-0')
    expect(primaryCss).toContain('.site-hdr[data-v-site-header]')
    expect(primaryCss).toContain('.site-layout-main[data-v-site-layout]')

    // Page/batch CSS files under (site)/layout.vue do NOT duplicate tokens, prose, or layout CSS!
    for (const stem of ['index', 'guide-slug', 'components-slug']) {
      const pageCssRel = files.find((f) =>
        new RegExp(`^assets/css/pages/${stem}-[a-f0-9]{8}\\.css$`).test(f),
      )
      expect(pageCssRel, `missing ${stem} css`).toBeDefined()
      const pageCss = read(outDir, pageCssRel!)
      expect(pageCss).not.toContain('--lu-token-0')
      expect(pageCss).not.toContain('.prose-rule-0')
      expect(pageCss).not.toContain('.site-layout-main')
    }

    // Standalone minimal-*.vue pages outside (site)/layout.vue emit self-contained 1-<link> page CSS (no common-2)
    expect(files.some((f) => /^assets\/css\/common-2(?:-[a-f0-9]{8})?\.css$/.test(f))).toBe(false)
    expect(read(outDir, 'minimal-button.html').match(/rel="stylesheet"/g)?.length).toBe(1)
    expect(read(outDir, 'minimal-pagination.html').match(/rel="stylesheet"/g)?.length).toBe(1)
    const minBtnCss = files.find((f) =>
      /^assets\/css\/pages\/minimal-button-[a-f0-9]{8}\.css$/.test(f),
    )!
    expect(minBtnCss).toBeDefined()
    expect(read(outDir, minBtnCss)).toContain('--lu-token-0')
    expect(read(outDir, minBtnCss)).not.toContain('.prose-rule-0')

    // Every single built HTML page has strictly <= 2 stylesheet links
    const htmlFiles = files.filter((f) => f.endsWith('.html'))
    expect(htmlFiles).toHaveLength(67)
    for (const htmlRel of htmlFiles) {
      const html = read(outDir, htmlRel)
      expect(html.match(/rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(2)
    }
    // 0 B JS benchmark page remains strictly 0 external scripts
    expect(read(outDir, 'minimal-button.html')).not.toContain('<script src=')
    expect(read(outDir, 'minimal-button.html')).not.toContain('<script type="module"')
  }, 30_000)

  it('splits dual disjoint layouts into common-[hash].css and common-2-[hash].css while keeping standalone 404.vue as 1 <link> across hash modes and cssCodeSplit: false', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Dual Layouts</title></head><body></body></html>`,
      'src/pages/(docs)/layout.vue': `<template><div class="docs-layout p-4"><slot /></div></template>
<style scoped>.docs-layout { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }</style>`,
      'src/pages/(docs)/docs/intro.vue': `<template><article class="doc-intro">Intro</article></template>
<style scoped>.doc-intro { color: #0f172a; }</style>`,
      'src/pages/(docs)/docs/guide.vue': `<template><article class="doc-guide">Guide</article></template>
<style scoped>.doc-guide { color: #1e293b; }</style>`,
      'src/pages/(docs)/docs/api.vue': `<template><article class="doc-api">API</article></template>
<style scoped>.doc-api { color: #334155; }</style>`,
      'src/pages/(marketing)/layout.vue': `<template><div class="mkt-layout flex"><slot /></div></template>
<style scoped>.mkt-layout { background: #fafafa; }</style>`,
      'src/pages/(marketing)/index.vue': `<template><section class="mkt-home">Home</section></template>
<style scoped>.mkt-home { font-size: 20px; }</style>`,
      'src/pages/(marketing)/pricing.vue': `<template><section class="mkt-price">Pricing</section></template>
<style scoped>.mkt-price { font-size: 18px; }</style>`,
      'src/pages/404.vue': `<template><main class="not-found">404</main></template>
<style scoped>.not-found { text-align: center; }</style>`,
    })

    // Direct unit check on resolveBucketOutputFileName for common-2.css
    expect(
      resolveBucketOutputFileName(
        { logicalFileName: 'assets/css/common-2.css', kind: 'common', segments: [] },
        '.mkt{}',
        'external',
      ),
    ).toMatch(/^assets\/css\/common-2-[a-f0-9]{8}\.css$/)

    for (const hash of ['external', 'all', 'none'] as const) {
      const outDir = createTempDir(`vst-dual-layout-${hash}-`)
      await runBuild({
        root,
        build: { outDir, emptyOutDir: true },
        plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ hash })],
      })

      const files = listFilesRecursive(outDir)
      assertValidStaticLinks(files, (rel) => read(outDir, rel))

      const common1 = files.find((f) =>
        hash === 'none'
          ? f === 'assets/css/common.css'
          : /^assets\/css\/common-[a-f0-9]{8}\.css$/.test(f),
      )
      const common2 = files.find((f) =>
        hash === 'none'
          ? f === 'assets/css/common-2.css'
          : /^assets\/css\/common-2-[a-f0-9]{8}\.css$/.test(f),
      )
      expect(common1, `common1 missing for hash=${hash}`).toBeDefined()
      expect(common2, `common2 missing for hash=${hash}`).toBeDefined()
      expect(
        files.some((f) => /^assets\/css\/common-3(?:-[a-f0-9]{8})?\.css$/.test(f)),
        `unexpected common-3 for hash=${hash}`,
      ).toBe(false)

      expect(read(outDir, common1!)).toContain('.docs-layout')
      expect(read(outDir, common1!)).not.toContain('.mkt-layout')
      expect(read(outDir, common2!)).toContain('.mkt-layout')
      expect(read(outDir, common2!)).not.toContain('.docs-layout')

      // Standalone 404.html gets exactly 1 <link rel="stylesheet"> (pages/404*.css) with UnoCSS + transitions + .not-found in exact order
      const html404 = read(outDir, '404.html')
      expect(html404.match(/rel="stylesheet"/g)?.length).toBe(1)
      expect(html404).not.toContain(common1!)
      expect(html404).not.toContain(common2!)
      const css404File = files.find((f) =>
        hash === 'all'
          ? /^assets\/css\/pages\/404-[a-f0-9]{8}\.css$/.test(f)
          : f === 'assets/css/pages/404.css',
      )
      expect(css404File).toBeDefined()
      const css404 = read(outDir, css404File!)
      expect(css404).toContain('@view-transition')
      expect(css404).toContain('.not-found')
    }

    // cssCodeSplit: false still merges into single style-[hash].css
    const singleOut = createTempDir('vst-dual-layout-nosplit-')
    await runBuild({
      root,
      build: { outDir: singleOut, emptyOutDir: true, cssCodeSplit: false },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })
    const singleFiles = listFilesRecursive(singleOut).filter((f) => f.endsWith('.css'))
    expect(singleFiles).toHaveLength(1)
    expect(singleFiles[0]).toMatch(/^assets\/css\/style-[a-f0-9]{8}\.css$/)
  }, 30_000)
})
