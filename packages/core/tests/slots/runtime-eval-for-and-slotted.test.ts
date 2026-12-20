import { describe, expect, it } from 'vitest'
import {
  compilePage,
  compileSfc,
  createCompilePageCache,
  nodeRuntime,
  type CompilerRuntime,
  type StaticDataResolver,
} from '../../src/index.js'
import { browserRuntime, compilePageBrowser, compileSfcBrowser } from '../../src/browser.js'
import { parseForExpression } from '../../src/compiler/render-helpers.js'
import { setDefaultCompilerRuntime } from '../../src/runtime/adapter.js'
import { createMemoryResolver } from '../helpers.js'

describe('Task 5: Async CompilerRuntime, AST initial eval, v-for Set/Map & defaults, isPureStaticExpression, and :slotted', () => {
  it('retains custom/browser CompilerRuntime across async loadStaticData & renderTemplateNodes await boundaries and isolates inlineSource from CompilePageCache', async () => {
    let defaultCalls = 0
    let customCalls = 0

    const poisonedDefault: CompilerRuntime = {
      parseScriptAst(code, jsx) {
        defaultCalls++
        return nodeRuntime.parseScriptAst(code, jsx)
      },
      parseJsExpression(code) {
        defaultCalls++
        return nodeRuntime.parseJsExpression(code)
      },
      stripTypeScript(code, file) {
        defaultCalls++
        return nodeRuntime.stripTypeScript(code, file)
      },
      formatCode(code, parser) {
        defaultCalls++
        return nodeRuntime.formatCode(code, parser)
      },
    }

    const trackedBrowserRuntime: CompilerRuntime = {
      parseScriptAst(code, jsx) {
        customCalls++
        return browserRuntime.parseScriptAst(code, jsx)
      },
      parseJsExpression(code) {
        customCalls++
        return browserRuntime.parseJsExpression(code)
      },
      stripTypeScript(code, file) {
        customCalls++
        return browserRuntime.stripTypeScript(code, file)
      },
      formatCode(code, parser) {
        customCalls++
        return browserRuntime.formatCode(code, parser)
      },
    }

    const baseResolver = createMemoryResolver({
      '/src/data/items.json': JSON.stringify([{ id: 1, title: 'Async Item' }]),
      '/src/components/Card.vue': `<script setup lang="ts">
const { label = 'card' } = defineProps<{ label?: string }>()
</script>
<template><article>{{ label }}: <slot /></article></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import items from '../data/items.json'
import Card from '../components/Card.vue'
const count = ref(1)
const next = computed(() => count.value + items.length)
function inc() { count.value++ }
</script>
<template>
  <Card :label="items[0].title">
    <span v-for="({ title }, idx) in items">{{ idx }}:{{ title }}:{{ next }}</span>
    <button @click="inc">+</button>
  </Card>
</template>`,
    })

    const asyncResolver: StaticDataResolver = {
      resolveImport: (s, i) => baseResolver.resolveImport(s, i),
      readFile: (f) => baseResolver.readFile(f),
      async loadStaticData(f) {
        await new Promise((r) => setTimeout(r, 15))
        return baseResolver.loadStaticData(f)
      },
    }

    setDefaultCompilerRuntime(poisonedDefault, true)
    try {
      const res = await compilePageBrowser({
        entryFile: '/src/pages/index.vue',
        resolver: asyncResolver,
        runtime: trackedBrowserRuntime,
      })
      expect(res.html).toContain('Async Item')
      expect(customCalls).toBeGreaterThan(0)
      expect(defaultCalls).toBe(0)
    } finally {
      setDefaultCompilerRuntime(nodeRuntime, true)
    }

    // Verify inlineSource compileSfc never pollutes disk CompilePageCache
    const cache = createCompilePageCache()
    const diskRes1 = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: baseResolver,
      compileCache: cache,
    })
    const inlineRes = await compileSfc(
      `<template><p>Inline override</p></template>`,
      '/src/pages/index.vue',
    )
    expect(inlineRes.html).toContain('Inline override')
    const diskRes2 = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: baseResolver,
      compileCache: cache,
    })
    expect(diskRes2.html).toBe(diskRes1.html)
  })

  it('unwraps chained ref.value & computed.value via AST during initial eval without corrupting strings, member paths, or shadowed params', async () => {
    const sfc = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
const a = ref(1)
const b = ref(a.value + 1)
const other = { a: { value: 100 } }
const c = computed(() => {
  const list = [{ value: 10 }]
  return b.value + other.a.value + list.reduce((acc, a) => acc + a.value, 0)
})
const literal = computed(() => 'a.value=' + a.value)
function bump() { a.value++ }
</script>
<template>
  <p>{{ a }}|{{ b }}|{{ c }}|{{ literal }}</p>
  <button @click="bump">+</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ChainedInitial.vue', { format: false })
      expect(res.html).toContain(
        '<span data-bind="chained-initial-t-1">1</span>|<span data-bind="chained-initial-t-2">2</span>|<span data-bind="chained-initial-t-3">112</span>|<span data-bind="chained-initial-t-4">a.value=1</span>',
      )
    }
  })

  it('parses multi-line v-for, comma/in defaults, and iterates Set & Map in both static and dynamic v-for', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const staticSet = new Set(['s1', 's2'])
const staticMap = new Map([['k1', 'v1'], ['k2', 'v2']])
const staticRows = [{ a: undefined }, { a: 'custom' }]
const dynSet = ref(new Set(['d1']))
const dynMap = ref(new Map([['mk', 7]]))
function addDyn() {
  dynSet.value = new Set(['d1', 'd2'])
  dynMap.value = new Map([['mk', 8], ['mk2', 9]])
}
</script>
<template>
  <ul class="static-set">
    <li
      v-for="
        (tag, idx)
        in staticSet
      "
    >{{ idx }}:{{ tag }}</li>
  </ul>
  <ul class="static-map">
    <li v-for="([k, v], i) of staticMap">{{ i }}:{{ k }}={{ v }}</li>
  </ul>
  <ul class="defaults">
    <li v-for="({ a = 'x,y' }, i) in staticRows">{{ i }}:{{ a }}</li>
  </ul>
  <div class="dyn-set"><span v-for="item in dynSet">{{ item }}</span></div>
  <div class="dyn-map"><em v-for="([k, v], idx) in dynMap">{{ idx }}:{{ k }}={{ v }}</em></div>
  <button ref="btn" @click="addDyn">Add</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ForSetMap.vue', { format: false })
      expect(res.html).toContain('<li>0:s1</li><li>1:s2</li>')
      expect(res.html).toContain('<li>0:k1=v1</li><li>1:k2=v2</li>')
      expect(res.html).toContain('<li>0:x,y</li><li>1:custom</li>')
      expect(res.html).toContain('<span>d1</span>')
      expect(res.html).toContain('<em>0:mk=7</em>')
    }

    expect(
      parseForExpression("({ a = 'x,y in z' }, idx) in staticRows", '/src/ForSetMap.vue'),
    ).toEqual({
      valuePattern: "{ a = 'x,y in z' }",
      indexVar: 'idx',
      keyVar: null,
      sourceExpr: 'staticRows',
    })
  })

  it('does not fold impure Math.random(), arr.sort(), or IIFEs as compile-time staticConsts', async () => {
    const sfc = `<script setup lang="ts">
const seed = [3, 1, 2]
const rand = Math.random()
const mutated = [3, 1, 2].sort()
const iife = (() => 42)()
</script>
<template><div>{{ seed.length }}</div></template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ImpureCheck.vue', { format: false })
      expect(res.hasInteraction).toBe(true)
      expect(res.js).toContain('Math.random()')
      expect(res.js).toMatch(/\[\s*3,\s*1,\s*2\s*\]\.sort\(\)/)
      expect(res.js).toContain('(() => 42)()')
    }
  })

  it('scopes :slotted(.foo) via data-v-*-s on direct slotted elements (including wrapperless <slot />) without leaking to internal or nested elements, and preserves data-v-* on dynamic :style / v-show', async () => {
    const resolver = createMemoryResolver({
      '/src/components/BareSlot.vue': `<template><slot /></template>
<style scoped>
:slotted(.badge) { color: red; }
</style>`,
      '/src/components/CardSlot.vue': `<template>
  <section class="card">
    <div class="badge">Internal badge</div>
    <slot><div class="badge">Fallback badge</div></slot>
  </section>
</template>
<style scoped>
.card :slotted(.badge) { font-weight: 700; }
</style>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import BareSlot from '../components/BareSlot.vue'
import CardSlot from '../components/CardSlot.vue'
const color = ref('teal')
const shown = ref(true)
</script>
<template>
  <BareSlot>
    <div class="badge"><span class="badge">Nested grandson</span></div>
    <p class="plain">Unmatched</p>
  </BareSlot>
  <CardSlot>
    <span class="badge">Direct card slot</span>
  </CardSlot>
  <CardSlot />
  <div class="dyn-style" :style="{ color }">Styled</div>
  <div class="dyn-show" v-show="shown">Shown</div>
</template>
<style scoped>
.dyn-style[style] { border: 1px solid; }
.dyn-show[style] { opacity: 0.9; }
</style>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      const allCss = res.styles.map((s) => s.code).join('\n')

      // 1. Wrapperless <slot /> CSS uses .badge[data-v-bare-slot-s] (no ancestor [data-v-bare-slot] required!)
      expect(allCss).toContain('.badge[data-v-bare-slot-s]')
      expect(allCss).not.toContain('[data-v-bare-slot] .badge')
      expect(allCss).toContain('.card[data-v-card-slot] .badge[data-v-card-slot-s]')

      // 2. Direct slotted .badge gets data-v-bare-slot-s, nested grandson .badge and unmatched .plain do NOT!
      expect(res.html).toContain(
        '<div class="badge" data-v-bare-slot-s><span class="badge">Nested grandson</span></div>',
      )
      expect(res.html).toContain('<p class="plain">Unmatched</p>')

      // 3. Internal .badge inside CardSlot does NOT get data-v-card-slot-s, while direct slotted & fallback .badge DO!
      expect(res.html).toContain('<div class="badge">Internal badge</div>')
      expect(res.html).toContain('<span class="badge" data-v-card-slot-s>Direct card slot</span>')
      expect(res.html).toContain('<div class="badge" data-v-card-slot-s>Fallback badge</div>')

      // 4. Dynamic :style and v-show set hasDynamicAttr = true so [style] scoped rules retain data-v-index!
      expect(res.html).toMatch(/class="dyn-style"[^>]*\bdata-v-index\b/)
      expect(res.html).toMatch(/class="dyn-show"[^>]*\bdata-v-index\b/)
    }

    // 5. Layout :slotted(.page) wrapping raw HTML with quoted `>` (`title="Vue -> Static"`) never corrupts attributes!
    const layoutResolver = createMemoryResolver({
      '/src/layouts/default.vue': `<template><div class="shell"><slot /></div></template>
<style scoped>
:slotted(.page) { max-width: 960px; }
</style>`,
      '/src/pages/index.vue': `<template>
  <main class="page" title="Vue -> Static">Hello</main>
  <img class="page" alt="Step 1 -> Step 2" />
</template>`,
    })
    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        layouts: ['/src/layouts/default.vue'],
        resolver: layoutResolver,
        format: false,
      })
      expect(res.html).toContain(
        '<main title="Vue -> Static" class="page" data-v-default-s>Hello</main>',
      )
      expect(res.html).toContain('<img alt="Step 1 -> Step 2" class="page" data-v-default-s>')
    }
  })
})
