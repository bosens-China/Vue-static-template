import path from 'node:path'
import { createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import vueStatic from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

const REACTIVITY_VENDOR_URL =
  '/__vue-static/assets/js/vendor/@vue-static-template/core/reactivity.js'

afterEach(() => {
  cleanup()
})

function createReactivityFixture(): string {
  return createTempProject({
    'index.html': `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Dev Server Test</title></head><body></body></html>
`,
    'src/composables/useCounter.ts': `import { computed, ref } from 'vite-plugin-vue-static'

export function useCounter(start = 1) {
  const count = ref(start)
  const doubled = computed(() => count.value * 2)
  function inc() {
    count.value++
  }
  return { count, doubled, inc }
}
`,
    'src/components/CounterPanel.vue': `<script setup lang="ts">
import { useCounter } from '@/composables/useCounter'

const { count, doubled, inc } = useCounter(1)
</script>
<template>
  <button class="counter-btn" type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
    'src/components/WatchedTable.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'

const page = ref(1)
const summary = ref('page-1')

watch(page, (next) => {
  summary.value = \`page-\${next}\`
})

function nextPage() {
  page.value++
}
</script>
<template>
  <section class="watched-table">
    <button type="button" @click="nextPage">Next</button>
    <span>{{ summary }}</span>
  </section>
</template>
`,
    'src/pages/page-a.vue': `<script setup lang="ts">
import CounterPanel from '@/components/CounterPanel.vue'
</script>
<template>
  <main class="page-a"><CounterPanel /></main>
</template>
`,
    'src/pages/page-b.vue': `<script setup lang="ts">
import WatchedTable from '@/components/WatchedTable.vue'
</script>
<template>
  <main class="page-b"><WatchedTable /></main>
</template>
`,
  })
}

async function startDevServer(root: string, base = '/') {
  const server = await createServer({
    root,
    base,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': path.join(root, 'src') } },
    plugins: [vueStatic({ format: false })],
    server: { port: 0, host: '127.0.0.1', hmr: false },
  })
  await server.listen()
  const addr = server.httpServer?.address()
  const port = typeof addr === 'object' && addr ? addr.port : 0
  return { server, origin: `http://127.0.0.1:${port}` }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url)
  expect(res.status, `Expected 200 for ${url}`).toBe(200)
  return res.text()
}

async function assertReactivityBarrelExportsWatch(origin: string): Promise<void> {
  const barrelCode = await fetchText(`${origin}${REACTIVITY_VENDOR_URL}`)
  const reExportMatch = /export\s+\*\s+from\s+["']([^"']+)["']/.exec(barrelCode)
  expect(reExportMatch?.[1], `Expected full export * barrel, got:\n${barrelCode}`).toBeTruthy()
  expect(barrelCode).not.toMatch(/export\s*\{[^}]*\}\s*from/)

  const targetUrl = reExportMatch![1]!.startsWith('/')
    ? `${origin}${reExportMatch![1]!}`
    : new URL(reExportMatch![1]!, `${origin}${REACTIVITY_VENDOR_URL}`).href
  const runtimeCode = await fetchText(targetUrl)
  for (const api of [
    'ref',
    'computed',
    'effect',
    'watch',
    'watchEffect',
    'isRef',
    'unref',
    'toValue',
  ]) {
    expect(runtimeCode).toContain(api)
  }
}

describe('vite-plugin-vue-static dev server virtual vendor modules (DF-13)', () => {
  it('exports watch from virtual reactivity barrel when Page A (no watch) loads before Page B (with watch)', async () => {
    const root = createReactivityFixture()
    const { server, origin } = await startDevServer(root)
    try {
      // 1. Load Page A first (uses ref/computed via composable, NO watch) and warm its scripts + virtual reactivity module
      const pageAHtml = await fetchText(`${origin}/page-a.html`)
      expect(pageAHtml).toContain('counter-btn')
      const pageAScript = /src="(\/__vue-static\/assets\/js\/pages\/[^"]+\.js)"/.exec(pageAHtml)
      expect(pageAScript?.[1]).toBeTruthy()
      const pageAJs = await fetchText(`${origin}${pageAScript![1]!}`)
      const counterCompMatch = /from\s+["']([^"']*counter-panel\.js)["']/.exec(pageAJs)
      expect(counterCompMatch?.[1]).toBeTruthy()
      const counterCompJs = await fetchText(
        new URL(counterCompMatch![1]!, `${origin}${pageAScript![1]!}`).href,
      )
      expect(counterCompJs).toContain('reactivity.js')
      expect(counterCompJs).not.toContain('watch')

      // Fetch reactivity barrel after Page A so Vite caches it in server.moduleGraph
      await assertReactivityBarrelExportsWatch(origin)

      // 2. Now load Page B (child component uses watch) and verify its scripts + reactivity module export watch
      const pageBHtml = await fetchText(`${origin}/page-b.html`)
      expect(pageBHtml).toContain('watched-table')
      const pageBScript = /src="(\/__vue-static\/assets\/js\/pages\/[^"]+\.js)"/.exec(pageBHtml)
      expect(pageBScript?.[1]).toBeTruthy()
      const pageBJs = await fetchText(`${origin}${pageBScript![1]!}`)
      const tableCompMatch = /from\s+["']([^"']*watched-table\.js)["']/.exec(pageBJs)
      expect(tableCompMatch?.[1]).toBeTruthy()
      const tableCompJs = await fetchText(
        new URL(tableCompMatch![1]!, `${origin}${pageBScript![1]!}`).href,
      )
      expect(tableCompJs).toContain('watch')
      expect(tableCompJs).toContain('reactivity.js')

      await assertReactivityBarrelExportsWatch(origin)
    } finally {
      await server.close()
    }
  }, 30000)

  it('exports watch on cold-start when Page B is loaded directly', async () => {
    const root = createReactivityFixture()
    const { server, origin } = await startDevServer(root)
    try {
      const pageBHtml = await fetchText(`${origin}/page-b.html`)
      expect(pageBHtml).toContain('watched-table')
      const pageBScript = /src="(\/__vue-static\/assets\/js\/pages\/[^"]+\.js)"/.exec(pageBHtml)
      expect(pageBScript?.[1]).toBeTruthy()
      const pageBJs = await fetchText(`${origin}${pageBScript![1]!}`)
      const tableCompMatch = /from\s+["']([^"']*watched-table\.js)["']/.exec(pageBJs)
      expect(tableCompMatch?.[1]).toBeTruthy()
      const tableCompJs = await fetchText(
        new URL(tableCompMatch![1]!, `${origin}${pageBScript![1]!}`).href,
      )
      expect(tableCompJs).toContain('watch')

      await assertReactivityBarrelExportsWatch(origin)
    } finally {
      await server.close()
    }
  }, 30000)

  it('invalidates cached third-party vendor virtual module when a later page introduces a default import', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Vendor Invalidation Test</title></head><body></body></html>
`,
      'node_modules/demo-vendor/package.json': JSON.stringify({
        name: 'demo-vendor',
        version: '1.0.0',
        type: 'module',
        main: './index.js',
        exports: './index.js',
      }),
      'node_modules/demo-vendor/index.js': `export function formatTag(v) { return '[' + v + ']' }
export default function createBadge(v) { return 'badge:' + v }
`,
      'src/pages/named-only.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { formatTag } from 'demo-vendor'

const text = ref('init')
function run() {
  text.value = formatTag('ok')
}
</script>
<template><button type="button" @click="run">{{ text }}</button></template>
`,
      'src/pages/with-default.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import createBadge from 'demo-vendor'

const text = ref('init')
function run() {
  text.value = createBadge('ok')
}
</script>
<template><button type="button" @click="run">{{ text }}</button></template>
`,
    })

    const { server, origin } = await startDevServer(root)
    try {
      const vendorUrl = `${origin}/__vue-static/assets/js/vendor/demo-vendor.js`

      // 1. Load named-only page first and cache virtual vendor module in server.moduleGraph
      await fetchText(`${origin}/named-only.html`)
      const firstVendorCode = await fetchText(vendorUrl)
      expect(firstVendorCode).toMatch(/export\s+\*\s+from/)
      expect(firstVendorCode).not.toMatch(/export\s*\{\s*default\s*\}\s*from/)

      // 2. Load page with default import — compileRoute should invalidate cached vendor module
      await fetchText(`${origin}/with-default.html`)
      const updatedVendorCode = await fetchText(vendorUrl)
      expect(updatedVendorCode).toMatch(/export\s*\{\s*default\s*\}\s*from/)
      expect(updatedVendorCode).toMatch(/export\s+\*\s+from/)
    } finally {
      await server.close()
    }
  }, 30000)

  it('serves nested route sharing first segment with subpath base without double-stripping base', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>`,
      'src/pages/index.vue': `<template><main>home-root</main></template>`,
      'src/pages/404.vue': `<template><main>custom-404</main></template>`,
      'src/pages/docs/intro.vue': `<template><main>nested-docs-intro</main></template>`,
    })

    const { server, origin } = await startDevServer(root, '/docs/')
    try {
      const html = await fetchText(`${origin}/docs/docs/intro.html`)
      expect(html).toContain('nested-docs-intro')
      expect(html).not.toContain('custom-404')
    } finally {
      await server.close()
    }
  }, 30000)
})
