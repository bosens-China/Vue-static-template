import fs from 'node:fs'
import path from 'node:path'
import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

function createCaptureLogger(): { logger: Logger; infos: string[] } {
  const infos: string[] = []
  const noop = () => {}
  const logger: Logger = {
    hasWarned: false,
    info(msg) {
      infos.push(msg)
    },
    warn: noop,
    warnOnce: noop,
    error: noop,
    clearScreen: noop,
    hasErrorLogged: () => false,
  }
  return { logger, infos }
}

function createMultiPageFixture(): Record<string, string> {
  return {
    'index.html': `<!doctype html><html><head><title>Bundle Strategy</title></head><body><div id="app"></div></body></html>`,
    'src/composables/useTheme.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
export function useTheme() {
  const mode = ref('light')
  const toggle = () => { mode.value = mode.value === 'light' ? 'dark' : 'light' }
  return { mode, toggle }
}
`,
    'src/components/ThemeToggle.vue': `<script setup lang="ts">
import { useTheme } from '../composables/useTheme'
const { mode, toggle } = useTheme()
</script>
<template><button type="button" class="theme-btn" @click="toggle">{{ mode }}</button></template>`,
    'src/components/CounterA.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button type="button" class="counter-a" @click="inc">A:{{ count }}</button></template>`,
    'src/components/CounterB.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(10)
function inc() { count.value++ }
</script>
<template><button type="button" class="counter-b" @click="inc">B:{{ count }}</button></template>`,
    'src/pages/pure-static.vue': `<template><main><h1>Zero JS Page</h1></main></template>`,
    'src/pages/(docs)/layout.vue': `<script setup lang="ts">
import ThemeToggle from '../../components/ThemeToggle.vue'
</script>
<template><div class="shell"><ThemeToggle /><main><slot /></main></div></template>`,
    'src/pages/(docs)/doc-a.vue': `<script setup lang="ts">
import CounterA from '../../components/CounterA.vue'
</script>
<template><section><h1>Doc A</h1><CounterA /></section></template>`,
    'src/pages/(docs)/doc-b.vue': `<script setup lang="ts">
import CounterB from '../../components/CounterB.vue'
</script>
<template><section><h1>Doc B</h1><CounterB /></section></template>`,
  }
}

describe('bundleStrategy: readable vs compact', () => {
  it('consolidates single-page <1 KB component glue in compact mode while preserving 0 B static pages and deduped shared chunks', async () => {
    const readableRoot = createTempProject(createMultiPageFixture())
    await build({
      root: readableRoot,
      configFile: false,
      logLevel: 'silent',
      build: { minify: true },
      plugins: [vueStatic({ navigation: false, bundleStrategy: 'readable' })],
    })
    const readableJs = listFilesRecursive(path.join(readableRoot, 'dist')).filter((f) =>
      f.endsWith('.js'),
    )
    expect(readableJs.some((f) => f.startsWith('assets/js/components/counter-a'))).toBe(true)
    expect(readableJs.some((f) => f.startsWith('assets/js/components/counter-b'))).toBe(true)
    expect(readableJs.some((f) => f.startsWith('assets/js/components/theme-toggle'))).toBe(true)
    expect(readableJs.some((f) => f.startsWith('assets/js/composables/'))).toBe(true)

    const compactRoot = createTempProject(createMultiPageFixture())
    const { logger, infos } = createCaptureLogger()
    await build({
      root: compactRoot,
      configFile: false,
      logLevel: 'info',
      customLogger: logger,
      build: { minify: true },
      plugins: [
        vueStatic({
          navigation: false,
          bundleStrategy: 'compact',
          strictStatic: ['pure-static.html'],
          reportStatic: true,
        }),
      ],
    })

    const compactDist = path.join(compactRoot, 'dist')
    const compactJs = listFilesRecursive(compactDist).filter((f) => f.endsWith('.js'))

    // 1. Pure static page remains strictly 0 B JS (0 <script> tags)
    const staticHtml = fs.readFileSync(path.join(compactDist, 'pure-static.html'), 'utf-8')
    expect(staticHtml).not.toContain('<script')

    // 2. Zero standalone <1 KB single-page component glue chunks under assets/js/components/
    expect(compactJs.filter((f) => f.startsWith('assets/js/components/'))).toEqual([])
    expect(compactJs.filter((f) => f.startsWith('assets/js/composables/'))).toEqual([])
    expect(compactJs.length).toBeLessThan(readableJs.length)

    // 3. Single-page components are inlined into their page entries
    const docAFile = compactJs.find((f) => /^assets\/js\/pages\/doc-a-[\w-]+\.js$/.test(f))!
    const docBFile = compactJs.find((f) => /^assets\/js\/pages\/doc-b-[\w-]+\.js$/.test(f))!
    expect(docAFile).toBeDefined()
    expect(docBFile).toBeDefined()
    const docAEntry = fs.readFileSync(path.join(compactDist, docAFile), 'utf-8')
    const docBEntry = fs.readFileSync(path.join(compactDist, docBFile), 'utf-8')
    expect(docAEntry).toContain('counter-a-t-1')
    expect(docBEntry).toContain('counter-b-t-1')
    expect(docAEntry).not.toContain('counter-b-t-1')
    expect(docBEntry).not.toContain('counter-a-t-1')

    // 4. Shared layout code (ThemeToggle + useTheme) is deduplicated into a shared chunk
    const sharedChunks = compactJs.filter((f) => f.startsWith('assets/js/chunks/'))
    expect(sharedChunks.length).toBe(1)
    const sharedCode = fs.readFileSync(path.join(compactDist, sharedChunks[0]!), 'utf-8')
    expect(sharedCode).toContain('dark')
    expect(docAEntry).not.toContain('dark')
    expect(docBEntry).not.toContain('dark')

    // 5. Shared reactivity runtime remains deduplicated in vendor
    expect(compactJs.some((f) => /^assets\/js\/vendor\/reactivity-/.test(f))).toBe(true)

    // 6. Both interactive pages reference their entry and modulepreload the shared chunk
    const docAHtml = fs.readFileSync(path.join(compactDist, 'doc-a.html'), 'utf-8')
    const docBHtml = fs.readFileSync(path.join(compactDist, 'doc-b.html'), 'utf-8')
    expect(docAHtml).toContain(sharedChunks[0]!)
    expect(docBHtml).toContain(sharedChunks[0]!)

    // 7. reportStatic accurately reports 1 static + 2 interactive pages
    const reportMsg = infos.find((m) => m.includes('Page client-JS attribution:'))
    expect(reportMsg).toBeDefined()
    expect(reportMsg).toContain(
      '1 static (0 B JS), 2 interactive (2 with shared reactivity runtime)',
    )
    expect(reportMsg).toContain('pure-static.html (route "/pure-static"): 0 B JS')
    expect(reportMsg).toContain('external composable `useTheme` (src/composables/useTheme.ts)')
  }, 30_000)

  it('enforces strictStatic accurately with exact component chains under bundleStrategy: compact', async () => {
    const root = createTempProject(createMultiPageFixture())
    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        build: { minify: true },
        plugins: [vueStatic({ navigation: false, bundleStrategy: 'compact', strictStatic: true })],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      expect(msg).toContain('[STRICT_STATIC_VIOLATION]')
      expect(msg).toContain('doc-a.html')
      expect(msg).not.toContain('pure-static.html')
      expect(msg).toContain('ThemeToggle.vue')
      expect(msg).toContain('external composable `useTheme` (src/composables/useTheme.ts)')
      return true
    })
  }, 30_000)

  it('keeps single-page >= 1 KB npm vendor packages in hashed assets/js/vendor/ chunks under compact mode', async () => {
    const bigPayload = Array.from({ length: 80 }, (_, i) => `series_${i}_label_payload`).join('|')
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Vendor</title></head><body><div id="app"></div></body></html>`,
      'node_modules/mock-chart-lib/package.json': JSON.stringify({
        name: 'mock-chart-lib',
        version: '1.0.0',
        type: 'module',
        exports: { '.': './index.js' },
      }),
      'node_modules/mock-chart-lib/index.js': `export const CHART_DATA = ${JSON.stringify(bigPayload)}\nexport function renderChartLabel(n) { return CHART_DATA.slice(0, 12) + ':' + n }\n`,
      'src/pages/index.vue': `<template><main>Static Home</main></template>`,
      'src/pages/chart.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { renderChartLabel } from 'mock-chart-lib'
const label = ref('init')
function draw() { label.value = renderChartLabel(42) }
</script>
<template><button type="button" @click="draw">{{ label }}</button></template>`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { minify: true },
      plugins: [vueStatic({ navigation: false, bundleStrategy: 'compact' })],
    })

    const distDir = path.join(root, 'dist')
    const jsFiles = listFilesRecursive(distDir).filter((f) => f.endsWith('.js'))
    const vendorChunk = jsFiles.find((f) => /^assets\/js\/vendor\/mock-chart-lib-/.test(f))
    expect(vendorChunk).toBeDefined()

    const chartEntry = jsFiles.find((f) => /^assets\/js\/pages\/chart-[\w-]+\.js$/.test(f))!
    expect(chartEntry).toBeDefined()
    const pageEntry = fs.readFileSync(path.join(distDir, chartEntry), 'utf-8')
    expect(pageEntry).toContain('mock-chart-lib-')
    expect(pageEntry).not.toContain('series_79_label_payload')

    const staticHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    expect(staticHtml).not.toContain('<script')
  }, 30_000)

  it('defaults to bundleStrategy: auto (compact by default with Vite minify, readable when build.minify is false)', async () => {
    const defaultRoot = createTempProject(createMultiPageFixture())
    await build({
      root: defaultRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ navigation: false })],
    })
    const defaultDist = path.join(defaultRoot, 'dist')
    const defaultJs = listFilesRecursive(defaultDist).filter((f) => f.endsWith('.js'))
    expect(defaultJs.filter((f) => f.startsWith('assets/js/components/'))).toEqual([])
    expect(defaultJs.filter((f) => f.startsWith('assets/js/composables/'))).toEqual([])
    expect(defaultJs.filter((f) => f.startsWith('assets/js/chunks/')).length).toBe(1)
    expect(fs.readFileSync(path.join(defaultDist, 'pure-static.html'), 'utf-8')).not.toContain(
      '<script',
    )

    const readableRoot = createTempProject(createMultiPageFixture())
    await build({
      root: readableRoot,
      configFile: false,
      logLevel: 'silent',
      build: { minify: false },
      plugins: [vueStatic({ navigation: false })],
    })
    const readableJs = listFilesRecursive(path.join(readableRoot, 'dist')).filter((f) =>
      f.endsWith('.js'),
    )
    expect(readableJs.some((f) => f.startsWith('assets/js/components/counter-a'))).toBe(true)
    expect(readableJs.some((f) => f.startsWith('assets/js/composables/'))).toBe(true)
  }, 30_000)

  it('routes <1 KB npm vendor sub-dependencies to vendor-shared so vendor chunks never import from ../pages/', async () => {
    const bigPayload = Array.from({ length: 80 }, (_, i) => `postcss_token_${i}_value`).join('|')
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Vendor Subdep</title></head><body><div id="app"></div></body></html>`,
      'node_modules/tiny-color-dep/package.json': JSON.stringify({
        name: 'tiny-color-dep',
        version: '1.0.0',
        main: './index.cjs',
      }),
      'node_modules/tiny-color-dep/index.cjs': `module.exports = { paint: function (s) { return '[' + s + ']' } }\n`,
      'node_modules/mock-big-vendor/package.json': JSON.stringify({
        name: 'mock-big-vendor',
        version: '1.0.0',
        main: './index.cjs',
      }),
      'node_modules/mock-big-vendor/index.cjs': `const tiny = require('tiny-color-dep')\nconst DATA = ${JSON.stringify(bigPayload)}\nmodule.exports = { format: function (x) { return tiny.paint(DATA.slice(0, 8) + ':' + x) } }\n`,
      'src/pages/playground/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import bigVendor from 'mock-big-vendor'
const out = ref('idle')
function run() { out.value = bigVendor.format('ok') }
</script>
<template><button type="button" @click="run">{{ out }}</button></template>`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { minify: true },
      plugins: [vueStatic({ navigation: false, bundleStrategy: 'compact' })],
    })

    const distDir = path.join(root, 'dist')
    const vendorFiles = listFilesRecursive(distDir).filter(
      (f) => f.startsWith('assets/js/vendor/') && f.endsWith('.js'),
    )
    expect(vendorFiles.some((f) => /^assets\/js\/vendor\/mock-big-vendor-/.test(f))).toBe(true)
    expect(vendorFiles.some((f) => /^assets\/js\/vendor\/vendor-shared-/.test(f))).toBe(true)

    for (const vf of vendorFiles) {
      const code = fs.readFileSync(path.join(distDir, vf), 'utf-8')
      expect(code, `vendor chunk ${vf} must not import from ../pages/`).not.toMatch(/\.\.\/pages\//)
    }

    const playgroundEntry = listFilesRecursive(distDir).find((f) =>
      /^assets\/js\/pages\/playground\/index-[\w-]+\.js$/.test(f),
    )!
    expect(playgroundEntry).toBeDefined()
    const pageEntry = fs.readFileSync(path.join(distDir, playgroundEntry), 'utf-8')
    expect(pageEntry).not.toContain('paint')
  }, 30_000)
})
