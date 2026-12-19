import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import {
  compilePage as compilePageBrowser,
  compileSfc as compileSfcBrowser,
} from '../../src/browser.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import { createMemoryResolver } from '../helpers.js'

describe('V042-01: defineEmits with colon event names (e.g. update:modelValue)', () => {
  it('generates valid identifier callbacks in child & parent (standard + signal modes, camel & kebab listeners)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuSegmented.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { modelValue = 'a', options = ['a', 'b'] } = defineProps<{ modelValue?: string; options?: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [v: string]; change: [v: string] }>()
const current = ref(modelValue)
function select(next: string) { current.value = next; emit('update:modelValue', next); emit('change', next) }
</script><template><div class="seg"><button type="button" @click="select('b')">{{ current }}</button></div></template>`,
      '/src/components/SignalSegmented.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const { modelValue = 'a' } = defineProps<{ modelValue?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()
const active = ref(modelValue)
watch(active, (val) => { emit('update:modelValue', val) })
function toggle() { active.value = active.value === 'a' ? 'b' : 'a' }
</script><template><button type="button" @click="toggle">{{ active }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuSegmented from '../components/LuSegmented.vue'
import SignalSegmented from '../components/SignalSegmented.vue'
const selected = ref('a')
function onModelChange(val: string) { selected.value = val }
</script><template><main><LuSegmented :model-value="selected" @update:modelValue="onModelChange" @change="onModelChange" /><SignalSegmented :model-value="selected" @update:model-value="onModelChange" /><span>{{ selected }}</span></main></template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        format: false,
      })

      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      const segJs =
        res.scripts.find((s) => s.fileName === 'assets/js/components/lu-segmented.js')?.code ?? ''
      const sigJs =
        res.scripts.find((s) => s.fileName === 'assets/js/components/signal-segmented.js')?.code ??
        ''

      expect(parseScriptAst(pageJs).error).toBeNull()
      expect(parseScriptAst(segJs).error).toBeNull()
      expect(parseScriptAst(sigJs).error).toBeNull()

      // Child parameter destructuring & emit call sites must use valid JS identifiers
      expect(segJs).toContain('onUpdateModelValue')
      expect(segJs).not.toContain('onUpdate:modelValue')
      expect(segJs).toContain('onUpdateModelValue?.(next)')
      expect(segJs).toContain('onChange?.(next)')

      expect(sigJs).toContain('onUpdateModelValue')
      expect(sigJs).not.toContain('onUpdate:modelValue')
      expect(sigJs).toContain('onUpdateModelValue?.(val)')

      // Parent passes consistent callback keys for both @update:modelValue and @update:model-value
      expect(pageJs).not.toContain('onUpdate:modelValue')
      expect(pageJs).not.toContain('onUpdate:model-value')
      expect(pageJs.match(/onUpdateModelValue:\s*onModelChange/g)?.length).toBe(2)
    }
  })

  it('deduplicates normalized callback params against props and equivalent emit names', async () => {
    const resolver = createMemoryResolver({
      '/src/components/DupEmit.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { onChange } = defineProps<{ onChange?: () => void }>()
const emit = defineEmits<{
  change: []
  'update:open': [v: boolean]
  'update:open-state': [v: boolean]
}>()
const open = ref(false)
function flip() {
  open.value = !open.value
  emit('update:open', open.value)
  onChange?.()
}
</script>
<template><button @click="flip">{{ open }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import DupEmit from '../components/DupEmit.vue'
</script>
<template><DupEmit /></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js =
      res.scripts.find((s) => s.fileName === 'assets/js/components/dup-emit.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    expect(js).toContain('onUpdateOpen?.(open)')
    // onChange must not appear twice in destructured params
    const header = js.split('\n').find((l) => l.startsWith('export function')) ?? ''
    expect(header.match(/\bonChange\b/g)?.length).toBe(1)
  })
})

describe('V041-05: conservative dead ref / unreachable watch pruning after static v-if pruning', () => {
  const tableComponent = `<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vite-plugin-vue-static'
const {
  rows = ['A', 'B', 'C'],
  pagination = true,
  initialPage = 1,
} = defineProps<{
  rows?: string[]
  pagination?: boolean
  initialPage?: number
}>()
const emit = defineEmits<{ 'page-change': [page: number] }>()
const tbodyEl = useTemplateRef<HTMLElement>('tbody')
const currentPage = ref(Math.max(1, initialPage))
const totalPages = computed(() => Math.max(1, Math.ceil(rows.length / 2)))
const pagedRows = computed(() => rows.slice((currentPage.value - 1) * 2, currentPage.value * 2))

function syncVisibleRows() {
  if (tbodyEl.value) tbodyEl.value.dataset.page = String(currentPage.value)
}

function goToPage(next: number) {
  currentPage.value = Math.min(totalPages.value, Math.max(1, next))
  emit('page-change', currentPage.value)
}

watch(currentPage, () => {
  syncVisibleRows()
})
</script>
<template>
  <div class="table-wrap">
    <table v-if="pagination">
      <tbody ref="tbody">
        <tr v-for="r in pagedRows"><td>{{ r }}</td></tr>
      </tbody>
    </table>
    <table v-else>
      <tbody>
        <tr v-for="r in rows"><td>{{ r }}</td></tr>
      </tbody>
    </table>
    <button v-if="pagination" type="button" @click="goToPage(currentPage + 1)">Next</button>
  </div>
</template>`

  it('prunes unreachable ref, computed, helper, templateRef, emit, and watch to 0 B JS when static branch disables interaction', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuTable.vue': tableComponent,
      '/src/pages/static-table.vue': `<script setup lang="ts">
import LuTable from '../components/LuTable.vue'
</script>
<template><LuTable :pagination="false" /></template>`,
      '/src/pages/paged-table.vue': `<script setup lang="ts">
import LuTable from '../components/LuTable.vue'
</script>
<template><LuTable :pagination="true" /></template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const staticRes = await runCompile({
        entryFile: '/src/pages/static-table.vue',
        resolver,
        format: false,
      })
      expect(staticRes.scripts).toEqual([])
      expect(staticRes.npmImports).toEqual([])
      expect(staticRes.html).not.toContain('data-c=')
      expect(staticRes.html).toContain('<td>A</td>')
      expect(staticRes.html).toContain('<td>C</td>')

      const pagedRes = await runCompile({
        entryFile: '/src/pages/paged-table.vue',
        resolver,
        format: false,
      })
      const tableJs =
        pagedRes.scripts.find((s) => s.fileName === 'assets/js/components/lu-table.js')?.code ?? ''
      expect(tableJs).toContain('watch(currentPage')
      expect(tableJs).toContain('syncVisibleRows')
      expect(tableJs).toContain('goToPage')
      expect(pagedRes.npmImports).toContain('@vue-static-template/core/reactivity')
    }
  })

  it('prunes only the dead feature slice when another interactive feature remains active', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
const pagination = false
const currentPage = ref(1)
const pageLabel = computed(() => 'P' + currentPage.value)
function syncRows() {
  console.log(currentPage.value)
}
watch(currentPage, () => {
  syncRows()
})

const sortAsc = ref(true)
function toggleSort() {
  sortAsc.value = !sortAsc.value
}
</script>
<template>
  <div>
    <span v-if="pagination">{{ pageLabel }}</span>
    <button type="button" @click="toggleSort">{{ sortAsc ? 'ASC' : 'DESC' }}</button>
  </div>
</template>`,
      '/src/HybridTable.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(true)
    expect(parseScriptAst(res.js).error).toBeNull()
    expect(res.js).toContain('toggleSort')
    expect(res.js).not.toContain('currentPage')
    expect(res.js).not.toContain('syncRows')
    expect(res.js).not.toContain('watch(')
  })

  it('never prunes watch({ immediate: true }), watchEffect, escaping refs, or impure ref initializers', async () => {
    const cases: Array<{ name: string; sfc: string; expectMatches: Array<string | RegExp> }> = [
      {
        name: 'immediate watch',
        sfc: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const page = ref(1)
watch(page, (v) => { console.log(v) }, { immediate: true })
</script><template><div /></template>`,
        expectMatches: ['watch(page,'],
      },
      {
        name: 'watchEffect',
        sfc: `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const page = ref(1)
watchEffect(() => { console.log(page.value) })
</script><template><div /></template>`,
        expectMatches: ['watchEffect('],
      },
      {
        name: 'escaped ref passed to external function',
        sfc: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const page = ref(1)
;(window as unknown as Record<string, (r: unknown) => void>).__bind?.(page)
watch(page, (v) => { console.log(v) })
</script><template><div /></template>`,
        expectMatches: ['watch(page,'],
      },
      {
        name: 'impure ref initializer',
        sfc: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const token = ref(Math.random())
</script><template><div /></template>`,
        expectMatches: ['Math.random()'],
      },
      {
        name: 'service get, map callback, string immediate, impure watch/computed args',
        sfc: `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
const dead = ref(1)
const p1 = ref(1)
const p2 = ref(2)
watch(dead, () => {})
const r1 = (window as unknown as { api: { get: (u: string) => number } }).api.get('/init')
const r2 = [1, 2].map((x) => { console.log(x); return x })
const c1 = computed((() => () => p1.value)())
watch(p1, (v) => { console.log(v) }, { 'immediate': true })
watch(p2, (() => (v: number) => console.log(v))())
</script><template><div /></template>`,
        expectMatches: [
          /\.api\.get\(['"]\/init['"]\)/,
          /\.map\(\(x\)/,
          /computed\(/,
          /['"]immediate['"]:\s*true/,
          /watch\(p2,/,
        ],
      },
      {
        name: 'nested computed via composable, TS cast mutation, destructuring write & defaults',
        sfc: `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
const dead = ref(1)
const ext = useCounter()
const compB = computed(() => ext.count.value + dead.value)
const compA = computed(() => compB.value)
watch(compA, (v) => { console.log(v) })
const items = ref<string[]>([])
const page = ref(1)
const { a = console.log('side') } = {} as { a?: unknown }
function helper() { return 42 }
function run(v = helper()) {
  ;(items.value as string[]).push(String(v))
  ;[page.value] = [2]
}
watch(items, () => {})
watch(page, () => {})
</script><template><button @click="run()">Go</button></template>`,
        expectMatches: [
          /watch\(compA,/,
          /watch\(items,/,
          /watch\(page,/,
          /function helper\(\)/,
          /console\.log\(['"]side['"]\)/,
        ],
      },
      {
        name: 'shorthand :count bind inside dynamic v-if block',
        sfc: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const show = ref(true)
const count = ref(1)
const dead = ref(0)
watch(dead, () => {})
watch(count, () => {})
</script><template><div v-if="show"><span :count /></div></template>`,
        expectMatches: ['watch(count,'],
      },
    ]

    for (const c of cases) {
      for (const runSfc of [compileSfc, compileSfcBrowser]) {
        const res = await runSfc(c.sfc, `/src/${c.name.replace(/[^a-z0-9]+/gi, '-')}.vue`, {
          format: false,
        })
        expect(res.hasInteraction, c.name).toBe(true)
        for (const pattern of c.expectMatches) {
          if (pattern instanceof RegExp) expect(res.js, `${c.name}: ${pattern}`).toMatch(pattern)
          else expect(res.js, `${c.name}: ${pattern}`).toContain(pattern)
        }
      }
    }
  })

  it('preserves parent wrapper data-c anchor when root child component prunes to 0 B JS', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuTable.vue': tableComponent,
      '/src/components/TableWrapper.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuTable from './LuTable.vue'
const clicks = ref(0)
function onRootClick() { clicks.value++ }
</script><template><LuTable :pagination="false" @click="onRootClick" /></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import TableWrapper from '../components/TableWrapper.vue'
</script><template><TableWrapper /></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain(
      '<div data-c="table-wrapper-1" style="display: contents"><div data-ref="table-wrapper-div-1"',
    )
    expect(res.html).not.toContain('lu-table')
    expect(res.scripts.some((s) => s.fileName.includes('lu-table'))).toBe(false)
    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
    expect(pageJs).toContain('[data-c="table-wrapper-1"]')
  })
})
