import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('vite-plugin-vue-static composables & on-demand reactivity bundling', () => {
  it('shares composables/*.js and a single minified reactivity vendor chunk while keeping static and simple-ref pages at 0 runtime', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Composables Test</title></head><body></body></html>
`,
      'src/composables/useCounter.ts': `import { computed, ref, watch } from 'vite-plugin-vue-static'

export function useCounter(start = 0) {
  const count = ref(start)
  const doubled = computed(() => count.value * 2)
  const history = ref<number[]>([start])

  watch(count, (next) => {
    history.value = [...history.value, next]
  })

  function inc() {
    count.value++
  }

  return { count, doubled, history, inc }
}
`,
      'src/components/CounterA.vue': `<script setup lang="ts">
import { useCounter } from '@/composables/useCounter'

const { count, doubled, inc } = useCounter(1)
</script>
<template>
  <button type="button" @click="inc">A: {{ count }} / {{ doubled }}</button>
</template>
`,
      'src/components/CounterB.vue': `<script setup lang="ts">
import { useCounter } from '../composables/useCounter'

const { count, inc } = useCounter(10)
</script>
<template>
  <button type="button" @click="inc">B: {{ count }}</button>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import CounterA from '@/components/CounterA.vue'
import CounterB from '@/components/CounterB.vue'
</script>
<template>
  <main>
    <CounterA />
    <CounterB />
  </main>
</template>
`,
      'src/pages/simple.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const n = ref(0)
function add() {
  n.value++
}
</script>
<template>
  <button type="button" @click="add">{{ n }}</button>
</template>
`,
      'src/pages/about.vue': `<template><main><h1>Pure Static</h1></main></template>`,
    })

    const dist = path.join(root, 'dist')
    await runBuild({
      root,
      resolve: {
        alias: {
          '@': path.join(root, 'src'),
        },
      },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    expect(files).toContain('assets/js/composables/use-counter.js')
    expect(files).toContain('assets/js/components/counter-a.js')
    expect(files).toContain('assets/js/components/counter-b.js')

    const reactivityVendors = files.filter((f) =>
      /^assets\/js\/vendor\/reactivity-[^/]+\.js$/.test(f),
    )
    expect(reactivityVendors).toHaveLength(1)

    const reactivityCode = read(dist, reactivityVendors[0]!)
    // Lightweight minified deep-reactive runtime (< 10 KB raw, < 3.5 KB gzip)
    expect(reactivityCode.length).toBeLessThan(10 * 1024)
    expect(zlib.gzipSync(reactivityCode).length).toBeLessThan(3584)

    const composableCode = read(dist, 'assets/js/composables/use-counter.js')
    expect(composableCode).toContain('useCounter')
    expect(composableCode).toContain('../vendor/reactivity-')

    const counterACode = read(dist, 'assets/js/components/counter-a.js')
    const counterBCode = read(dist, 'assets/js/components/counter-b.js')
    expect(counterACode).toContain('../composables/use-counter.js')
    expect(counterBCode).toContain('../composables/use-counter.js')
    expect(counterACode).toContain('../vendor/reactivity-')

    // Index page preloads both composable and reactivity vendor
    const indexHtml = read(dist, 'index.html')
    expect(indexHtml).toContain('rel="modulepreload" href="./assets/js/composables/use-counter.js"')
    expect(indexHtml).toContain(`rel="modulepreload" href="./${reactivityVendors[0]!}"`)

    // Simple ref-only page stays 0 B reactivity runtime
    const simpleJs = read(dist, 'assets/js/pages/simple.js')
    expect(simpleJs).toMatch(/(?:let|var) n = 0/)
    expect(simpleJs).toContain('function updateN()')
    expect(simpleJs).not.toContain('reactivity')

    // Pure static page has 0 module JS
    const aboutHtml = read(dist, 'about.html')
    expect(aboutHtml).not.toContain('<script type="module"')
    expect(aboutHtml).toContain('Pure Static')
  })

  it('deduplicates same-basename composables across pages in build and resolves composables + reactivity in dev server', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Multi-Page Composables</title></head><body></body></html>
`,
      'src/features/a/useState.ts': `import { ref } from 'vite-plugin-vue-static'
export function useState() {
  return { label: ref('FROM_A') }
}
`,
      'src/features/b/useState.ts': `import { ref } from 'vite-plugin-vue-static'
export function useState() {
  return { label: ref('FROM_B') }
}
`,
      'src/pages/a.vue': `<script setup lang="ts">
import { useState } from '@/features/a/useState'
const { label } = useState()
</script>
<template><p>{{ label }}</p></template>
`,
      'src/pages/b.vue': `<script setup lang="ts">
import { useState } from '@/features/b/useState'
const { label } = useState()
</script>
<template><p>{{ label }}</p></template>
`,
    })

    const dist = path.join(root, 'dist')
    const aliases = { '@': path.join(root, 'src') }
    await runBuild({
      root,
      resolve: { alias: aliases },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    expect(files).toContain('assets/js/composables/use-state.js')
    expect(files).toContain('assets/js/composables/use-state-2.js')

    const code1 = read(dist, 'assets/js/composables/use-state.js')
    const code2 = read(dist, 'assets/js/composables/use-state-2.js')
    expect([code1, code2].some((c) => c.includes('FROM_A'))).toBe(true)
    expect([code1, code2].some((c) => c.includes('FROM_B'))).toBe(true)

    const pageAJs = read(dist, 'assets/js/pages/a.js')
    const pageBJs = read(dist, 'assets/js/pages/b.js')
    expect(pageAJs).not.toBe(pageBJs)

    // Verify Vite dev server resolves composables and reactivity without Node leaks
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false, hmr: false },
      optimizeDeps: { noDiscovery: true },
      resolve: { alias: aliases },
      plugins: [vueStatic()],
    })
    try {
      await server.transformIndexHtml('/a', read(root, 'index.html'))
      const transformedPage = await server.transformRequest('/__vue-static/assets/js/pages/a.js')
      expect(transformedPage?.code).toContain('useState')
      const transformedHook = await server.transformRequest('/src/features/a/useState.ts')
      expect(transformedHook?.code).toContain('FROM_A')
      expect(transformedHook?.code).not.toContain('node:fs')
    } finally {
      await server.close()
    }
  })
})
