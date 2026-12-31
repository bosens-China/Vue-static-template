import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { assertNoExternalCompileOnlyMacroImports } from '../../src/diagnostics/macro-guard.js'
import { inspectSite, vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, createTempDir, cleanup } = createTempTracker()

afterEach(cleanup)

describe('vite-plugin-vue-static lazy hydration build & inspect', () => {
  it('splits lazy components + lazy-only vendors out of initial modulepreload while keeping full static HTML', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'lazy-demo', type: 'module' }),
      'node_modules/lazy-chart-vendor/package.json': JSON.stringify({
        name: 'lazy-chart-vendor',
        type: 'module',
        main: './index.js',
      }),
      'node_modules/lazy-chart-vendor/index.js': `export function formatChartSeries(values) {
  return 'SERIES:' + values.join('|')
}
`,
      'src/components/EagerCounter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script>
<template>
  <button class="eager-btn" @click="inc">Eager: {{ n }}</button>
</template>`,
      'src/components/LazyChart.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { formatChartSeries } from 'lazy-chart-vendor'
const summary = ref('Initial Chart HTML')
function refresh() {
  summary.value = formatChartSeries([10, 20, 30])
}
</script>
<template>
  <section class="lazy-chart">
    <h2>Sales Chart</h2>
    <p>{{ summary }}</p>
    <button @click="refresh">Refresh</button>
  </section>
</template>
<style scoped>
.lazy-chart { border: 1px solid #ccc; }
</style>`,
      'src/components/MobileDrawer.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template>
  <aside class="mobile-drawer"><button @click="toggle">Drawer {{ open }}</button></aside>
</template>`,
      'src/components/StaticBanner.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template>
  <div class="static-banner">{{ label }}</div>
</template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import {
  defineAsyncComponent,
  hydrateOnIdle,
  hydrateOnMediaQuery,
  hydrateOnVisible,
} from 'vite-plugin-vue-static'
import EagerCounter from '../components/EagerCounter.vue'

const LazyChart = defineAsyncComponent({
  loader: () => import('../components/LazyChart.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '150px' }),
})
const MobileDrawer = defineAsyncComponent({
  loader: () => import('../components/MobileDrawer.vue'),
  hydrate: hydrateOnMediaQuery('(max-width: 768px)'),
})
const StaticBanner = defineAsyncComponent({
  loader: () => import('../components/StaticBanner.vue'),
  hydrate: hydrateOnIdle(),
})
</script>
<template>
  <main>
    <EagerCounter />
    <StaticBanner label="Static Banner Intact" />
    <LazyChart />
    <MobileDrawer />
  </main>
</template>`,
    })

    const outDir = createTempDir('vue-static-lazy-dist-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(outDir)
    const read = (rel: string) => fs.readFileSync(path.join(outDir, rel), 'utf-8')

    // Lazy components and lazy-only vendor are emitted as separate chunks
    expect(files).toContain('assets/js/pages/index.js')
    expect(files).toContain('assets/js/components/eager-counter.js')
    expect(files).toContain('assets/js/components/lazy-chart.js')
    expect(files).toContain('assets/js/components/mobile-drawer.js')
    const lazyVendor = files.find((f) =>
      /^assets\/js\/vendor\/lazy-chart-vendor-[\w-]+\.js$/.test(f),
    )
    expect(lazyVendor).toBeDefined()

    // Pure-static async component emits 0 B JS
    expect(files).not.toContain('assets/js/components/static-banner.js')

    // Full static HTML + scoped CSS are intact in initial HTML
    const html = read('index.html')
    expect(html).toMatch(/Eager: <span data-bind="eager-counter-t-1">0<\/span>/)
    expect(html).toContain('Static Banner Intact')
    expect(html).toContain('Sales Chart')
    expect(html).toContain('Initial Chart HTML')
    expect(html).toMatch(/Drawer <span data-bind="mobile-drawer-t-1">false<\/span>/)
    expect(html).toContain('data-c="lazy-chart-1"')
    expect(html).toContain('data-c="mobile-drawer-1"')

    // Extract all initial <link rel="modulepreload" ...> hrefs
    const preloadHrefs = [...html.matchAll(/<link\s+rel="modulepreload"\s+href="([^"]+)"/g)].map(
      (m) => m[1]!,
    )
    expect(preloadHrefs.some((h) => h.includes('eager-counter.js'))).toBe(true)
    expect(preloadHrefs.some((h) => h.includes('lazy-chart.js'))).toBe(false)
    expect(preloadHrefs.some((h) => h.includes('mobile-drawer.js'))).toBe(false)
    expect(preloadHrefs.some((h) => h.includes('lazy-chart-vendor'))).toBe(false)

    // Entry script uses dynamic import() and has no static import of lazy chunks or lazy vendor
    const entryJs = read('assets/js/pages/index.js')
    expect(entryJs).toContain('hydrateOnVisible')
    expect(entryJs).toContain('hydrateOnMediaQuery')
    expect(entryJs).toContain('import("../components/lazy-chart.js")')
    expect(entryJs).toContain('import("../components/mobile-drawer.js")')
    expect(entryJs).not.toMatch(/from\s+['"][^'"]*lazy-chart\.js/)
    expect(entryJs).not.toMatch(/from\s+['"][^'"]*mobile-drawer\.js/)
    expect(entryJs).not.toMatch(/from\s+['"][^'"]*lazy-chart-vendor/)

    // inspectSite() separates initialJsBytes vs lazyJsBytes and flags lazyComponents
    const inspection = await inspectSite({ root, configFile: false, pluginOptions: {} })
    const home = inspection.pages.find((p) => p.routePath === '/')
    expect(home).toBeDefined()
    expect(home!.initialJsBytes).toBeGreaterThan(0)
    expect(home!.lazyJsBytes).toBeGreaterThan(0)
    expect(home!.jsBytes).toBe(home!.initialJsBytes + home!.lazyJsBytes)
    expect(home!.lazyComponents).toEqual([
      'src/components/LazyChart.vue',
      'src/components/MobileDrawer.vue',
    ])
  }, 30_000)

  it('guards external .ts files from importing compile-time lazy hydration macros', () => {
    expect(() =>
      assertNoExternalCompileOnlyMacroImports(
        `import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'\nexport const x = defineAsyncComponent`,
        '/project/src/utils/bad.ts',
        '/project',
      ),
    ).toThrow(/EXTERNAL_COMPILE_ONLY_MACRO/)
  })
})
