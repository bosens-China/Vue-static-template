import { describe, expect, it } from 'vitest'
import { generateVirtualTsForSfc, mapVirtualOffsetToSfc } from '../../src/index.js'

describe('generateVirtualTsForSfc & mapVirtualOffsetToSfc', () => {
  it('translates <script setup>, auto-unwraps refs in <template>, and maps template spans back to SFC', () => {
    const source = `<script setup lang="ts">
import { computed, ref } from '@vue-static-template/core'
import ChildCard from './ChildCard.vue'

interface User {
  name: string
  age: number
}

const { title = 'Hi' } = defineProps<{ title?: string; items: User[] }>()
const count = ref(1)
const doubled = computed(() => count.value * 2)

function handleSelect(name: string) {
  console.log(name)
}
</script>

<template>
  <section>
    <h1>{{ title }}: {{ count + doubled }}</h1>
    <ul>
      <li v-for="(u, idx) in items" :key="u.name">
        <ChildCard :label="u.name" @pick="handleSelect(u.name)" />
        <span>{{ idx }}</span>
      </li>
    </ul>
  </section>
</template>
`
    const res = generateVirtualTsForSfc(source, '/app/src/pages/index.vue', {
      resolveVueImport: (spec) => (spec === './ChildCard.vue' ? './ChildCard.vue.ts' : null),
    })

    expect(res.hasScript).toBe(true)
    expect(res.hasTemplate).toBe(true)
    expect(res.code).toContain('import ChildCard from "./ChildCard.vue.ts"')
    expect(res.code).toContain('const count = __vstUnwrap(__vstRaw_count);')
    expect(res.code).toContain('__vstRenderComp(ChildCard)({')
    expect(res.code).toContain('for (const [u, idx] of __vstForEntries(items))')

    const idxLine = res.code
      .split('\n')
      .findIndex((line) => line.includes('void (count + doubled);'))
    expect(idxLine).toBeGreaterThan(-1)
    const lineText = res.code.split('\n')[idxLine]!
    const col = lineText.indexOf('doubled') + 1
    const mapped = mapVirtualOffsetToSfc(source, res.code, res.spans, idxLine + 1, col)
    expect(mapped).not.toBeNull()
    expect(mapped!.kind).toBe('template')
    const sfcLine = source.split('\n')[mapped!.line - 1]!
    expect(sfcLine.slice(mapped!.column - 1)).toContain('doubled')
  })

  it('supports generic components and declarationOnly mode', () => {
    const source = `<script setup lang="ts" generic="T extends { id: string } = { id: string }">
import LuIcon from './LuIcon.vue'
const { items } = defineProps<{ items: T[] }>()
const emit = defineEmits<{ select: [item: T] }>()
</script>
<template>
  <button v-for="item in items" :key="item.id" @click="emit('select', item)">
    <LuIcon />
    {{ item.id }}
  </button>
</template>
`
    const full = generateVirtualTsForSfc(source, '/app/GenericList.vue', {
      resolveVueImport: () => './LuIcon.vue.ts',
    })
    expect(full.code).toContain('function __vstSetup<T extends { id: string } = { id: string }>()')
    expect(full.code).toContain('Parameters<ReturnType<typeof __vstSetup<T>>>[0]')

    const declOnly = generateVirtualTsForSfc(source, '/app/node_modules/pkg/GenericList.vue', {
      declarationOnly: true,
      helpersImport: './_helpers.ts',
    })
    expect(declOnly.code).not.toContain('LuIcon.vue')
    expect(declOnly.code).not.toContain('for (const')
    expect(declOnly.code).toContain('__VstComponentProps<{ items: T[] }')
    // Destructured defineProps bindings must not be wrapped with __vstUnwrap (breaks generic T)
    expect(full.code).not.toContain('__vstRaw_items')
  })

  it('emits fallthrough attrs/events, typed scoped slots, v-for types, kebab defineModel, and native $event without as any', () => {
    const withSlots = `<script setup lang="ts" generic="T extends { id: string }">
export interface Opt { dense: boolean }
type LocalBox = { row: T }
defineProps<{ items: T[]; opt?: Opt }>()
defineSlots<{ row(props: LocalBox): unknown }>()
const count = defineModel<number>('item-count', { required: true })
</script>
<template>
  <div>
    <p v-for="({ id }: T, idx: number) in items" :key="id">
      <slot name="row" :row="items[idx]!" />
    </p>
    <input @input="console.log($event.target, count)" />
  </div>
</template>
`
    const res = generateVirtualTsForSfc(withSlots, '/app/Table.vue', {
      helpersImport: './_helpers.ts',
    })
    expect(res.code).not.toContain('as any')
    // Independent exported type hoists; generic-dependent type stays inside __vstSetup.
    expect(res.code.indexOf('export interface Opt')).toBeLessThan(
      res.code.indexOf('function __vstSetup'),
    )
    expect(res.code.indexOf('type LocalBox')).toBeGreaterThan(
      res.code.indexOf('function __vstSetup'),
    )
    // Kebab-case defineModel normalized to camelCase prop and emit.
    expect(res.code).toContain('"itemCount": __vst.__VstUnwrap<typeof count>')
    expect(res.code).toContain('"onUpdate:itemCount"?:')
    // Scoped slot outlet checked against defineSlots.
    expect(res.code).toContain('__vst.__vstCheckSlot<{ row(props: LocalBox): unknown }, "row">')
    // Typed destructured v-for re-declares annotated bindings inside the loop.
    expect(res.code).toContain('const { id }: T = __vstFor')
    expect(res.code).toContain('const idx: number = __vstFor')
    // Native event handler gets typed event from HTMLElementEventMap.
    expect(res.code).toContain('($event: __vst.__VstNativeEvent<"input">)')

    const inferred = generateVirtualTsForSfc(
      `<script setup lang="ts">\nconst label = 'ok'\n</script>\n<template><slot :label="label" /></template>\n`,
      '/app/SlotChild.vue',
      { helpersImport: './_helpers.ts' },
    )
    expect(inferred.code).not.toContain('as any')
    expect(inferred.code).toContain('__vst.__VstSlotsFromSites<ReturnType<typeof __vstTemplate>>')
    expect(inferred.code).toContain('__vst.__vstSlotSite()')

    const standalone = generateVirtualTsForSfc(
      `<template><button type="submit">Go</button></template>\n`,
      '/app/Btn.vue',
    )
    expect(standalone.code).toContain('"type"?: unknown')
    expect(standalone.code).toContain('"disabled"?: unknown')
    expect(standalone.code).toContain('"href"?: unknown')
    expect(standalone.code).toContain('HTMLElementEventMap')
  })
})
