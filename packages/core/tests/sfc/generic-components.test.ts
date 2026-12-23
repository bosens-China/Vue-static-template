import { describe, expect, it } from 'vitest'
import {
  checkSfc as checkSfcBrowser,
  compilePageBrowser,
  compileSfcBrowser,
  inspectSfcReactivity as inspectBrowser,
} from '../../src/browser.js'
import {
  analyzeEntryRequiredProps,
  checkSfc,
  compilePage,
  compileSfc,
  inspectSfcReactivity,
  validateEntryRequiredProps,
} from '../../src/index.js'
import { parseSfc } from '../../src/sfc/parse.js'
import { createMemoryResolver } from '../helpers.js'

const PAGE_COMPILERS = [
  ['node', compilePage],
  ['browser', compilePageBrowser],
] as const

const SFC_COMPILERS = [
  ['node', compileSfc],
  ['browser', compileSfcBrowser],
] as const

const REACTIVITY_INSPECTORS = [
  ['node', inspectSfcReactivity],
  ['browser', inspectBrowser],
] as const

describe('Vue 3.3+ generic components (<script setup lang="ts" generic="...">)', () => {
  it('captures non-empty scriptGeneric on ParsedSfc and ignores empty/boolean generic attrs', () => {
    const withGeneric = parseSfc(
      `<script setup lang="ts" generic="  T extends { id: string }, U = string  ">
defineProps<{ item: T }>()
</script>
<template><div>{{ item.id }}</div></template>`,
      'Generic.vue',
    )
    expect(withGeneric.scriptGeneric).toBe('T extends { id: string }, U = string')

    for (const attr of ['', ' generic=""', ' generic="   "', ' generic']) {
      const parsed = parseSfc(
        `<script setup lang="ts"${attr}>const a = 1</script><template><div>{{ a }}</div></template>`,
        'Plain.vue',
      )
      expect(parsed.scriptGeneric).toBeUndefined()
    }
  })

  it('compiles inline generic defineProps + defineSlots in Node and Browser', async () => {
    const listSfc = `<script setup lang="ts" generic="T extends { id: string; label: string }">
const { items, emptyText = 'Empty' } = defineProps<{ items: T[]; emptyText?: string }>()
defineSlots<{ item(props: { item: T; index: number }): unknown; empty?(): unknown }>()
</script>
<template>
  <ul v-if="items.length">
    <li v-for="(item, index) in items" :key="item.id">
      <slot name="item" :item="item" :index="index">{{ item.label }}</slot>
    </li>
  </ul>
  <p v-else><slot name="empty">{{ emptyText }}</slot></p>
</template>`
    expect(checkSfc(listSfc, { filename: 'GenericList.vue' }).ok).toBe(true)
    expect(checkSfcBrowser(listSfc, { filename: 'GenericList.vue' }).ok).toBe(true)

    const resolver = createMemoryResolver({
      '/project/src/components/GenericList.vue': listSfc,
      '/project/src/pages/index.vue': `<script setup lang="ts">
import GenericList from '../components/GenericList.vue'
const users = [{ id: 'u1', label: 'Ada' }, { id: 'u2', label: 'Linus' }]
</script>
<template>
  <GenericList :items="users" empty-text="None">
    <template #item="{ item, index }"><span>{{ index }}: {{ item.label }}</span></template>
  </GenericList>
</template>`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({ entryFile: '/project/src/pages/index.vue', resolver })
      expect(res.html).toContain('0: Ada')
      expect(res.html).toContain('1: Linus')
      expect(res.scripts).toHaveLength(0)
    }
  })

  it('resolves local and imported generic interface Props<T> in Node and Browser', async () => {
    const localSfc = `<script setup lang="ts" generic="T">
interface Props<Item> { items: Item[]; heading?: string }
const { items, heading = 'List' } = defineProps<Props<T>>()
</script>
<template><section><h2>{{ heading }}</h2><p>{{ items.length }}</p></section></template>`
    for (const [, runSfc] of SFC_COMPILERS) {
      const res = await runSfc(localSfc, 'LocalGeneric.vue', {
        props: { items: ['a', 'b'], heading: 'Items' },
      })
      expect(res.html).toContain('<h2>Items</h2>')
      expect(res.html).toContain('<p>2</p>')
    }

    const resolver = createMemoryResolver({
      '/project/src/components/types.ts': `
export interface BaseRow { id: string; title: string }
export interface ListProps<Item> { rows: Item[]; caption?: string }
export type RowCardProps<Item extends BaseRow> = Item & { badge?: string }`,
      '/project/src/components/TableView.vue': `<script setup lang="ts" generic="T extends BaseRow">
import type { BaseRow, ListProps } from './types'
const { rows, caption = 'Rows' } = defineProps<ListProps<T>>()
</script>
<template>
  <section><h3>{{ caption }}</h3><ul><li v-for="row in rows" :key="row.id">{{ row.title }}</li></ul></section>
</template>`,
      '/project/src/components/RowCard.vue': `<script setup lang="ts" generic="T extends BaseRow">
import type { BaseRow, RowCardProps } from './types'
const { id, title, badge = 'new' } = defineProps<RowCardProps<T>>()
</script>
<template><article :data-id="id">{{ title }} [{{ badge }}]</article></template>`,
      '/project/src/pages/index.vue': `<script setup lang="ts">
import TableView from '../components/TableView.vue'
import RowCard from '../components/RowCard.vue'
const rows = [{ id: 'r1', title: 'Alpha' }]
</script>
<template>
  <main>
    <TableView :rows="rows" caption="Data" />
    <RowCard id="r1" title="Alpha" badge="featured" class="card" />
  </main>
</template>`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({ entryFile: '/project/src/pages/index.vue', resolver })
      expect(res.html).toContain('<h3>Data</h3>')
      expect(res.html).toContain('<li>Alpha</li>')
      expect(res.html).toContain('data-id="r1"')
      expect(res.html).toContain('Alpha [featured]')
      expect(res.html).toContain('class="card"')
      expect(res.html).not.toMatch(/<article[^>]*\stitle=/)
      expect(res.usedFiles).toContain('/project/src/components/types.ts')
    }
  })

  it('resolves multi-param extends constraints, defaults, intersections, and Pick<T, K>', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/MultiGeneric.vue': `<script setup lang="ts" generic="T extends { id: string; name: string }, U extends string = string">
const { id, name, tag = 'default', meta } = defineProps<T & { tag?: U; meta: U }>()
</script>
<template><div :data-id="id">{{ name }} ({{ tag }} / {{ meta }})</div></template>`,
      '/project/src/components/PickedGeneric.vue': `<script setup lang="ts" generic="T extends { id: string; name: string; secret: string }, K extends 'id' | 'name' = 'id'">
const { id, name } = defineProps<Pick<T, K>>()
</script>
<template><span>{{ id }}:{{ name }}</span></template>`,
      '/project/src/pages/index.vue': `<script setup lang="ts">
import MultiGeneric from '../components/MultiGeneric.vue'
import PickedGeneric from '../components/PickedGeneric.vue'
</script>
<template>
  <main>
    <MultiGeneric id="m1" name="Widget" tag="v2" meta="ok" class="box" />
    <PickedGeneric id="p1" name="Core" />
  </main>
</template>`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({ entryFile: '/project/src/pages/index.vue', resolver })
      expect(res.html).toContain('data-id="m1"')
      expect(res.html).toContain('Widget (v2 / ok)')
      expect(res.html).toContain('class="box"')
      expect(res.html).not.toMatch(/<div[^>]*\smeta=/)
      expect(res.html).toContain('<span>p1:Core</span>')
    }
  })

  it('resolves generic defineEmits with tuple shorthand and generic event unions', async () => {
    const pickerSfc = `<script setup lang="ts" generic="T extends { id: string; label: string }, E extends 'select' | 'clear' = 'select'">
import { ref } from '@vue-static-template/core'
const { items } = defineProps<{ items: T[] }>()
const emit = defineEmits<{ (e: E, item: T | null): void }>()
const active = ref<T | null>(null)
function choose(item: T) { active.value = item; emit('select', item) }
function reset() { active.value = null; emit('clear', null) }
</script>
<template>
  <div>
    <button v-for="item in items" :key="item.id" type="button" @click="choose(item)">{{ item.label }}</button>
    <button type="button" @click="reset">Clear</button>
  </div>
</template>`
    expect(checkSfc(pickerSfc, { filename: 'Picker.vue' }).ok).toBe(true)

    const resolver = createMemoryResolver({
      '/project/src/components/ShortPicker.vue': `<script setup lang="ts" generic="T">
const { items } = defineProps<{ items: T[] }>()
const emit = defineEmits<{ select: [item: T] }>()
function pickFirst() { if (items[0] !== undefined) emit('select', items[0]) }
</script>
<template><button type="button" @click="pickFirst">Pick</button></template>`,
      '/project/src/pages/index.vue': `<script setup lang="ts">
import ShortPicker from '../components/ShortPicker.vue'
const items = ['alpha', 'beta']
function handleSelect(val: string) { console.log(val) }
</script>
<template><ShortPicker :items="items" @select="handleSelect" /></template>`,
    })

    for (const [, runCompile] of PAGE_COMPILERS) {
      const res = await runCompile({ entryFile: '/project/src/pages/index.vue', resolver })
      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      const compJs =
        res.scripts.find((s) => s.fileName === 'assets/js/components/short-picker.js')?.code ?? ''
      expect(pageJs).toContain('onSelect: handleSelect')
      expect(compJs).toContain('onSelect?.(')
    }
  })

  it('validates required props cleanly for generic components without unresolvable T errors', () => {
    const inlineSrc = `<script setup lang="ts" generic="T">
defineProps<{ items: T[]; title?: string }>()
</script>
<template><div>{{ items.length }} {{ title }}</div></template>`
    const inlineMissing = validateEntryRequiredProps({
      source: inlineSrc,
      filePath: '/project/Inline.vue',
      props: { title: 'Only optional' },
    })
    expect(inlineMissing).toHaveLength(1)
    expect(inlineMissing[0]?.code).toBe('MISSING_REQUIRED_PROP')
    expect(inlineMissing[0]?.message).toContain('"items"')
    expect(
      validateEntryRequiredProps({
        source: inlineSrc,
        filePath: '/project/Inline.vue',
        props: { items: [1, 2] },
      }),
    ).toHaveLength(0)

    const constrainedSrc = `<script setup lang="ts" generic="T extends { id: string; label?: string }, U extends string = string">
defineProps<T & { tag: U }>()
</script>
<template><div>{{ id }} {{ label }} {{ tag }}</div></template>`
    const info = analyzeEntryRequiredProps(constrainedSrc, '/project/Constrained.vue')
    expect(info.propNames).toEqual(['id', 'label', 'tag'])
    expect(info.requiredPropNames).toEqual(['id', 'tag'])

    const resolver = createMemoryResolver({
      '/project/types.ts': `export interface BoxProps<Item> { items: Item[]; empty?: string }`,
      '/project/Box.vue': `<script setup lang="ts" generic="T">
import type { BoxProps } from './types'
defineProps<BoxProps<T>>()
</script>
<template><div>{{ items.length }}</div></template>`,
    })
    const boxMissing = validateEntryRequiredProps({
      source: resolver.readFile('/project/Box.vue'),
      filePath: '/project/Box.vue',
      resolver,
      props: {},
    })
    expect(boxMissing).toHaveLength(1)
    expect(boxMissing[0]?.message).toContain('"items"')
  })

  it('enforces erasure safety for unconstrained vs primitive-constrained generics', () => {
    const unconstrainedRefSrc = `<script setup lang="ts" generic="T">
import { ref } from '@vue-static-template/core'
const selected = ref<T | null>(null)
function clear() { selected.value = null }
</script>
<template><button type="button" @click="clear">{{ selected }}</button></template>`

    const objectConstrainedSrc = `<script setup lang="ts" generic="T extends { id: string }">
import { ref } from '@vue-static-template/core'
const selected = ref<T | null>(null)
function clear() { selected.value = null }
</script>
<template><button type="button" @click="clear">{{ selected }}</button></template>`

    const defaultOnlySrc = `<script setup lang="ts" generic="T = string">
import { ref } from '@vue-static-template/core'
const selected = ref<T | null>(null)
function clear() { selected.value = null }
</script>
<template><button type="button" @click="clear">{{ selected }}</button></template>`

    const inferredPropRefSrc = `<script setup lang="ts" generic="T">
import { ref } from '@vue-static-template/core'
const { initial } = defineProps<{ initial: T }>()
const current = ref(initial)
function reset() { current.value = initial }
</script>
<template><button type="button" @click="reset">{{ current }}</button></template>`

    const primitiveConstrainedSrc = `<script setup lang="ts" generic="T extends string | number | boolean">
import { ref } from '@vue-static-template/core'
const { initial } = defineProps<{ initial: T }>()
const selected = ref<T | null>(null)
const current = ref(initial)
function reset() { selected.value = null; current.value = initial }
</script>
<template><button type="button" @click="reset">{{ current }} {{ selected }}</button></template>`

    const chainedPrimitiveSrc = `<script setup lang="ts" generic="T extends string, U extends T | number">
import { ref } from '@vue-static-template/core'
const active = ref<U | null>(null)
function clear() { active.value = null }
</script>
<template><button type="button" @click="clear">{{ active }}</button></template>`

    for (const [, inspect] of REACTIVITY_INSPECTORS) {
      for (const src of [
        unconstrainedRefSrc,
        objectConstrainedSrc,
        defaultOnlySrc,
        inferredPropRefSrc,
      ]) {
        const report = inspect(src, { filename: 'RuntimeGeneric.vue' })
        expect(report.mode).toBe('runtime')
        expect(report.usesRuntime).toBe(true)
      }

      const unconstrainedReport = inspect(unconstrainedRefSrc, { filename: 'Unconstrained.vue' })
      expect(unconstrainedReport.reasons.some((r) => r.code === 'NON_PRIMITIVE_REF')).toBe(true)

      for (const src of [primitiveConstrainedSrc, chainedPrimitiveSrc]) {
        const report = inspect(src, { filename: 'ErasedGeneric.vue' })
        expect(report.mode).toBe('erased')
        expect(report.usesRuntime).toBe(false)
        expect(report.reasons[0]?.code).toBe('ERASED_SCALAR_REFS')
      }
    }
  })

  it.each([
    ['T extends object', 'T & { label: string }'],
    ['T extends Record<string, unknown>', 'T & { label: string }'],
    ['T = {}', 'T & { label: string }'],
    ['T', 'T & { label: string }'],
  ])('ignores the memberless generic part of defineProps for <%s>', async (generic, type) => {
    const box = `<script setup lang="ts" generic="${generic}">
const { label } = defineProps<${type}>()
</script>
<template><b>{{ label }}</b></template>`
    expect(checkSfc(box, { filename: 'Box.vue' }).ok).toBe(true)
    const resolver = createMemoryResolver({
      '/src/pages/Box.vue': box,
      '/src/pages/index.vue': `<script setup lang="ts">
import Box from './Box.vue'
</script>
<template><Box label="hi" /></template>`,
    })
    for (const [, compile] of PAGE_COMPILERS) {
      const res = await compile({ entryFile: '/src/pages/index.vue', resolver })
      expect(res.html).toContain('<b>hi</b>')
    }
  })

  it('still reports defineProps<T>() when T gives no prop names', () => {
    const bare = `<script setup lang="ts" generic="T">
const props = defineProps<T>()
</script>
<template><b>{{ props }}</b></template>`
    expect(checkSfc(bare, { filename: 'Bare.vue' }).ok).toBe(false)
  })
})
