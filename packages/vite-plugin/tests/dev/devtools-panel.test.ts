import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { escapeHtmlAttr, renderPanelHtml } from '../../src/dev/devtools/panel/html.js'
import { analyzeReactivityReasons, hintForReason } from '../../src/dev/devtools/reasons.js'
import vueStatic, { inspectSite, type SiteInspection } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

function createFixture(): string {
  return createTempProject({
    'index.html': '<!doctype html><html><head><title>DT</title></head><body></body></html>',
    'src/composables/useCounter.ts': `import { ref } from 'vite-plugin-vue-static'
export function useCounter() {
  const count = ref(0)
  return { count, inc: () => count.value++ }
}
`,
    'src/components/Static.vue': `<template><p class="static-msg">hello</p></template>\n`,
    'src/components/Erased.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const n = ref(0)
function inc() {
  n.value++
}
</script>
<template><button @click="inc">{{ n }}</button></template>
`,
    'src/components/Watched.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'

const page = ref(1)
watch(page, () => {})
function next() {
  page.value++
}
</script>
<template><button @click="next">{{ page }}</button></template>
`,
    'src/components/Items.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const items = ref([1, 2])
function add() {
  items.value.push(3)
}
</script>
<template><button @click="add">{{ items.length }}</button></template>
`,
    'src/components/Ext.vue': `<script setup lang="ts">
import { useCounter } from '../composables/useCounter'

const { count, inc } = useCounter()
</script>
<template><button @click="inc">{{ count }}</button></template>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import Erased from '../components/Erased.vue'
import Static from '../components/Static.vue'
</script>
<template><main><Static /><Erased /></main></template>
`,
    'src/pages/watched.vue': `<script setup lang="ts">
import Watched from '../components/Watched.vue'
</script>
<template><main><Watched /></main></template>
`,
    'src/pages/docs/layout.vue': `<script setup lang="ts">
import Items from '../../components/Items.vue'
</script>
<template><div class="docs-shell"><Items /><slot /></div></template>
`,
    'src/pages/docs/index.vue': `<template><article>Docs</article></template>\n`,
  })
}

async function startDev(root: string, base: string, devtools?: boolean) {
  const server = await createServer({
    root,
    base,
    configFile: false,
    logLevel: 'silent',
    plugins: [vueStatic({ format: false, devtools })],
    server: { port: 0, host: '127.0.0.1', hmr: false },
  })
  await server.listen()
  const addr = server.httpServer?.address()
  const port = typeof addr === 'object' && addr ? addr.port : 0
  return { server, origin: `http://127.0.0.1:${port}` }
}

function assertInspection(data: SiteInspection, includeCode = true): void {
  expect(data.version).toBe(1)
  expect(data.metricsKind).toBe('dev-estimate')
  const byFile = new Map(data.components.map((c) => [c.file, c]))
  expect(byFile.get('src/components/Static.vue')?.tier).toBe('static')
  const erased = byFile.get('src/components/Erased.vue')!
  expect(erased.tier).toBe('erased')
  expect(erased.erasedBindings).toEqual([{ symbol: 'n', kind: 'ref', line: 4 }])
  expect(erased.jsBytes).toBeGreaterThan(0)
  if (includeCode) {
    expect(erased.source).toContain('const n = ref(0)')
    expect(erased.html).toContain('<button')
  } else {
    expect('source' in erased || 'html' in erased || 'js' in erased || 'css' in erased).toBe(false)
  }

  const watched = byFile.get('src/components/Watched.vue')!
  expect(watched.tier).toBe('runtime')
  expect(watched.reasons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: 'REACTIVITY_API',
        symbol: 'watch',
        line: 5,
        column: 1,
        hint: expect.stringContaining('@event'),
      }),
    ]),
  )
  const items = byFile.get('src/components/Items.vue')!
  expect(items.tier).toBe('runtime')
  expect(items.reasons[0]).toMatchObject({
    code: 'NON_PRIMITIVE_REF',
    symbol: 'items',
    line: 4,
    hint: expect.stringContaining('shallowRef()'),
  })
  const ext = byFile.get('src/components/Ext.vue')!
  expect(ext.tier).toBe('runtime')
  expect(ext.reasons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: 'EXTERNAL_COMPOSABLE',
        symbol: 'useCounter',
        line: 4,
        hint: expect.stringContaining('useXxx'),
      }),
    ]),
  )
  // A page that only boots child component inits has no own client logic.
  const homeEntry = byFile.get('src/pages/index.vue')!
  expect(homeEntry.tier).toBe('static')
  expect(homeEntry.jsBytes).toBeGreaterThan(0)

  const home = data.pages.find((p) => p.routePath === '/')!
  expect(home.isStatic).toBe(false)
  expect(home.usesReactivityRuntime).toBe(false)
  expect(home.runtimeAttributions).toEqual([])
  expect(home.jsBytes).toBeGreaterThan(0)

  const watchedPage = data.pages.find((p) => p.routePath === '/watched')!
  expect(watchedPage.usesReactivityRuntime).toBe(true)
  const watchedAttr = watchedPage.runtimeAttributions.find(
    (a) => a.file === 'src/components/Watched.vue',
  )!
  expect(watchedAttr.chain).toEqual([
    expect.objectContaining({ file: 'src/pages/watched.vue', kind: 'page' }),
    expect.objectContaining({
      file: 'src/components/Watched.vue',
      kind: 'component',
      tier: 'runtime',
    }),
  ])
  if (includeCode) {
    expect(watchedAttr.reasons).toContainEqual(
      expect.objectContaining({ code: 'REACTIVITY_API', symbol: 'watch', line: 5 }),
    )
  } else expect('reasons' in watchedAttr).toBe(false)

  const docsPage = data.pages.find((p) => p.routePath === '/docs/' || p.routePath === '/docs')!
  expect(docsPage.usesReactivityRuntime).toBe(true)
  const docsAttr = docsPage.runtimeAttributions.find((a) => a.file === 'src/components/Items.vue')!
  expect(docsAttr.chain).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ file: 'src/pages/docs/index.vue', kind: 'page' }),
      expect.objectContaining({ file: 'src/pages/docs/layout.vue', kind: 'layout' }),
      expect.objectContaining({
        file: 'src/components/Items.vue',
        kind: 'component',
        tier: 'runtime',
      }),
    ]),
  )
  if (includeCode) {
    expect(docsAttr.reasons).toEqual([
      expect.objectContaining({
        code: 'NON_PRIMITIVE_REF',
        symbol: 'items',
        line: 4,
        hint: expect.stringContaining('shallowRef()'),
      }),
    ])
  } else expect('reasons' in docsAttr).toBe(false)
  expect(data.summary.runtimeComponents).toBe(3)
  expect(data.summary.pages).toBe(3)
}

describe('vite dev /__vue-static/ devtools', () => {
  it('serves the panel and inspect.json on the default base', async () => {
    const { server, origin } = await startDev(createFixture(), '/')
    try {
      const panel = await fetch(`${origin}/__vue-static/`)
      expect(panel.status).toBe(200)
      expect(panel.headers.get('content-type')).toContain('text/html')
      const html = await panel.text()
      expect(html).toContain('站点总览')
      expect(html).toContain('组件编译对比与擦除分析')
      expect(html).toContain('prefers-color-scheme')
      expect(html).toContain('data-open-url="/__open-in-editor"')
      expect(html).toContain('开发期估算')
      expect(html).toContain('id="toast"')
      expect(html).toContain('overview-body')
      expect(html).not.toContain("querySelector('input').focus()")
      expect(html).not.toContain('innerHTML')
      expect(html).not.toMatch(/<script[^>]+src=/)

      const openProbe = await fetch(`${origin}/__open-in-editor`)
      expect(openProbe.status).toBe(500)
      expect(await openProbe.text()).toContain('launch-editor-middleware')

      const api = await fetch(`${origin}/__vue-static/api/inspect.json`)
      expect(api.status).toBe(200)
      expect(api.headers.get('content-type')).toContain('application/json')
      assertInspection((await api.json()) as SiteInspection)
    } finally {
      await server.close()
    }
  }, 60000)

  it('respects a custom /sub/ base', async () => {
    const { server, origin } = await startDev(createFixture(), '/sub/')
    try {
      const panel = await fetch(`${origin}/sub/__vue-static/`)
      expect(panel.status).toBe(200)
      const panelHtml = await panel.text()
      expect(panelHtml).toContain('站点总览')
      expect(panelHtml).toContain('data-open-url="/sub/__open-in-editor"')
      const openProbe = await fetch(`${origin}/sub/__open-in-editor`)
      expect(openProbe.status).toBe(500)
      expect(await openProbe.text()).toContain('launch-editor-middleware')
      const api = await fetch(`${origin}/sub/__vue-static/api/inspect.json`)
      expect(api.status).toBe(200)
      const data = (await api.json()) as SiteInspection
      expect(data.base).toBe('/sub/')
      assertInspection(data)
      const redirect = await fetch(`${origin}/sub/__vue-static`, { redirect: 'manual' })
      expect(redirect.status).toBe(302)
      expect(redirect.headers.get('location')).toBe('/sub/__vue-static/')
    } finally {
      await server.close()
    }
  }, 60000)

  it('is disabled with devtools: false', async () => {
    const { server, origin } = await startDev(createFixture(), '/', false)
    try {
      const api = await fetch(`${origin}/__vue-static/api/inspect.json`)
      expect(api.headers.get('content-type') ?? '').not.toContain('application/json')
      const panel = await fetch(`${origin}/__vue-static/`)
      expect(await panel.text()).not.toContain('Vue Static DevTools')
    } finally {
      await server.close()
    }
  }, 60000)
})

describe('inspectSite() and production build', () => {
  it('returns structured inspection data programmatically without writing dist/', async () => {
    const root = createFixture()
    const compact = await inspectSite({ root, configFile: false, pluginOptions: {} })
    assertInspection(compact, false)
    const full = await inspectSite({
      root,
      configFile: false,
      pluginOptions: {},
      includeCode: true,
    })
    assertInspection(full, true)
    expect(fs.existsSync(path.join(root, 'dist'))).toBe(false)
  }, 60000)

  it('escapes HTML attributes safely and guards protocol-relative editor URLs', () => {
    expect(escapeHtmlAttr(`a"b'c<d>e&f`)).toBe('a&quot;b&#39;c&lt;d&gt;e&amp;f')
    const html = renderPanelHtml({
      openInEditorUrl: '//evil.example/__open-in-editor',
      root: `/tmp/proj" onmouseover="alert(1)`,
    })
    expect(html).toContain('data-open-url="/__open-in-editor"')
    expect(html).toContain('data-root="/tmp/proj&quot; onmouseover=&quot;alert(1)"')
    expect(hintForReason('NON_PRIMITIVE_REF', 'items')).toContain('shallowRef()')
    expect(hintForReason('UNKNOWN_CODE')).toBeUndefined()
  })

  it('injects 0 B of devtools code into vite build output', async () => {
    const root = createFixture()
    const outDir = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const files = listFilesRecursive(outDir)
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(file.includes('__vue-static')).toBe(false)
      if (!/\.(?:html|js|css|json)$/.test(file)) continue
      const content = fs.readFileSync(path.join(outDir, file), 'utf-8')
      expect(content, file).not.toContain('Vue Static DevTools')
      expect(content, file).not.toContain('api/inspect.json')
      expect(content, file).not.toContain('__open-in-editor')
    }
  }, 60000)

  it('classifies required-object-prop pure static components as static (not unknown) and preserves symbol/line for UNSAFE_REF_USAGE', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head><title>Props</title></head><body></body></html>',
      'src/components/Compare.vue': `<script setup lang="ts">
interface Side { tone: string; label: string }
const { left, right } = defineProps<{ left: Side; right: Side }>()
</script>
<template><div :data-left="left.tone" :data-right="right.tone">{{ left.label }} vs {{ right.label }}</div></template>`,
      'src/components/FilterBar.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const visibleCount = ref(0)
function apply() {
  try {
    visibleCount.value = 5
  } catch {
    // noop
  }
}
</script>
<template><button @click="apply">{{ visibleCount }}</button></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import Compare from '../components/Compare.vue'
import FilterBar from '../components/FilterBar.vue'
</script>
<template><main><Compare :left="{ tone: 'a', label: 'A' }" :right="{ tone: 'b', label: 'B' }" /><FilterBar /></main></template>`,
    })

    const data = await inspectSite({ root, configFile: false, pluginOptions: {} })
    const byFile = new Map(data.components.map((c) => [c.file, c]))
    expect(byFile.get('src/components/Compare.vue')?.tier).toBe('static')
    expect(data.summary.unknownComponents).toBe(0)
    expect(
      data.summary.staticComponents +
        data.summary.erasedComponents +
        data.summary.runtimeComponents +
        data.summary.unknownComponents,
    ).toBe(data.summary.components)

    const filterBar = byFile.get('src/components/FilterBar.vue')!
    expect(filterBar.tier).toBe('runtime')
    expect(filterBar.reasons[0]).toMatchObject({
      code: 'UNSAFE_REF_USAGE',
      symbol: 'visibleCount',
      line: 6,
    })
    expect(filterBar.reasons[0]?.inferred).toBeUndefined()
  }, 60000)

  it('returns dedicated hints for onWatcherCleanup, all REACTIVITY_API symbols, and DEFINE_MODEL', () => {
    const cleanupHint = hintForReason('REACTIVITY_API', 'onWatcherCleanup')
    expect(cleanupHint).toContain('onWatcherCleanup()')
    expect(cleanupHint).not.toContain('判断')
    expect(hintForReason('REACTIVITY_API', 'watch')).toContain('@event')
    expect(hintForReason('REACTIVITY_API', 'watchEffect')).toContain('@event')
    expect(hintForReason('REACTIVITY_API', 'effect')).toContain('DOM')
    expect(hintForReason('REACTIVITY_API', 'nextTick')).toContain('DOM')
    for (const sym of ['isRef', 'unref', 'toValue']) {
      expect(hintForReason('REACTIVITY_API', sym)).toContain('.value')
    }
    expect(hintForReason('REACTIVITY_API', 'futureApi')).not.toContain('判断')
    expect(hintForReason('DEFINE_MODEL')).toContain('defineModel()')

    const sfc = `<script setup lang="ts">
import { onWatcherCleanup, ref, watch } from 'vite-plugin-vue-static'
const n = ref(0)
watch(n, () => { onWatcherCleanup(() => {}) })
</script>
<template><p>{{ n }}</p></template>`
    const analysis = analyzeReactivityReasons(sfc, 'Cleanup.vue')
    const cleanupReason = analysis.reasons.find((r) => r.symbol === 'onWatcherCleanup')
    expect(cleanupReason).toMatchObject({
      code: 'REACTIVITY_API',
      symbol: 'onWatcherCleanup',
      hint: expect.stringContaining('onWatcherCleanup()'),
    })
  })
})
