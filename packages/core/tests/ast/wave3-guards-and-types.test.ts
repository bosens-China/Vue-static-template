import type {} from '../../client.js'
import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc, ref, VueStaticCompileError } from '../../src/index.js'
import { serializeStaticVarOrThrow } from '../../src/codegen/helpers/local-imports.js'
import { createMemoryResolver } from '../helpers.js'

interface TupleEmits {
  change: [id: number]
  close: []
}

interface CallSigEmits {
  (e: 'change', id: number): void
  (e: 'close'): void
}

// Type-level verification under strict: true for both Vue 3.5 tuple interfaces and call signatures
function _typeCheckDefineEmits(): void {
  const emitTuple = defineEmits<TupleEmits>()
  emitTuple('change', 42)
  emitTuple('close')

  const emitCall = defineEmits<CallSigEmits>()
  emitCall('change', 42)
  emitCall('close')

  const emitInline = defineEmits<{ (e: 'select', key: string): void; (e: 'reset'): void }>()
  emitInline('select', 'tab-1')
  emitInline('reset')
}
void _typeCheckDefineEmits

describe('Wave 3 compile-time guards and readable script variants', () => {
  it('rejects multi-declarator statements containing reactivity primitives or macros with line/column', async () => {
    const cases = [
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const a = ref(0), b = ref(1)
</script>
<template><p>{{ a }} {{ b }}</p></template>`,
      `<script setup lang="ts">
import { ref, computed } from 'vite-plugin-vue-static'
const count = ref(1)
const x = 1, doubled = computed(() => count.value * 2)
</script>
<template><p>{{ doubled }}</p></template>`,
      `<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'
const id1 = useId(), id2 = useId()
</script>
<template><p :id="id1">{{ id2 }}</p></template>`,
      `<script setup lang="ts">
const { label } = defineProps<{ label: string }>(), extra = 1
</script>
<template><p>{{ label }} {{ extra }}</p></template>`,
    ]

    for (const sfc of cases) {
      let caught: unknown
      try {
        await compileSfc(sfc, 'MultiDecl.vue', { format: false })
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(VueStaticCompileError)
      const diag = (caught as VueStaticCompileError).diagnostic
      expect(diag.code).toBe('NO_MULTI_DECLARATOR_MACRO')
      expect(diag.line).toBeGreaterThan(0)
      expect(diag.column).toBeGreaterThan(0)
      expect(diag.message).toContain('Split each declaration')
    }

    // Plain multi-declarator browser variables remain allowed
    const plain = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
const a = 1, b = 2
function inc() { count.value += a + b }
</script>
<template><button type="button" @click="inc">{{ count }}</button></template>`,
      'PlainMultiDecl.vue',
      { format: false },
    )
    expect(plain.hasInteraction).toBe(true)
  })

  it('includes parameterized call example in @event inline/arrow error messages', async () => {
    const arrowSfc = `<template><button @click="() => selectTab(1)">Go</button></template>`
    await expect(compileSfc(arrowSfc, 'ArrowEvt.vue', { format: false })).rejects.toThrow(
      /selectTab\(item\.id\)/,
    )

    const assignSfc = `<template><button @click="count++">Go</button></template>`
    await expect(compileSfc(assignSfc, 'AssignEvt.vue', { format: false })).rejects.toThrow(
      /selectTab\(item\.id\)/,
    )
  })

  it('appends useXxx naming convention hint when a non-useXxx local helper returns a Ref or fails static serialization', async () => {
    const baseResolver = createMemoryResolver({
      '/proj/src/pages/index.vue': `<script setup lang="ts">
import { createCounter } from '../helpers/counter'
const state = createCounter()
</script>
<template><p>{{ state.count }}</p></template>`,
      '/proj/src/helpers/counter.ts': `export function createCounter() { return {} }`,
    })
    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/proj/src/helpers/counter.ts') {
          return { createCounter: () => ({ count: ref(0), inc: () => undefined }) }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    await expect(
      compilePage({ entryFile: '/proj/src/pages/index.vue', resolver, format: false }),
    ).rejects.toThrow(/useXxx.*\/\^use\[A-Z\]\//)

    expect(() => serializeStaticVarOrThrow('counterState', { count: ref(1) }, 'Test.vue')).toThrow(
      /useXxx.*\/\^use\[A-Z\]\//,
    )
    expect(() => serializeStaticVarOrThrow('createCounter', () => 1, 'Test.vue')).toThrow(
      /useXxx.*\/\^use\[A-Z\]\//,
    )
  })

  it('allocates deterministic sequential variant names (-2, -3) and reuses matching variant code', async () => {
    const resolver = createMemoryResolver({
      '/proj/src/components/Card.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { mode } = defineProps<{ mode: 'a' | 'b' | 'c' }>()
const n = ref(0)
function inc() { n.value++ }
</script>
<template>
  <div v-if="mode === 'a'"><button class="a" @click="inc">A:{{ n }}</button></div>
  <div v-else-if="mode === 'b'"><button class="b" :data-n="n" @click="inc">B</button></div>
  <div v-else><button class="c" @click="inc">C</button><span v-show="n > 0">active</span></div>
</template>`,
      '/proj/src/pages/index.vue': `<script setup lang="ts">
import Card from '../components/Card.vue'
</script>
<template><main><Card mode="a" /><Card mode="b" /><Card mode="b" /><Card mode="c" /></main></template>`,
    })

    const res = await compilePage({
      entryFile: '/proj/src/pages/index.vue',
      resolver,
      format: false,
    })
    const compFiles = res.scripts
      .filter((s) => s.fileName.startsWith('assets/js/components/'))
      .map((s) => s.fileName)
    expect(compFiles).toEqual([
      'assets/js/components/card.js',
      'assets/js/components/card-2.js',
      'assets/js/components/card-3.js',
    ])
  })

  it('handles signal prop-derived computed v-model, parenthesized TS assertions, typed v-for/slots, loop-head ref writes, and svg foreignObject', async () => {
    // 1. Signal child component: prop-derived computed + member v-model must not emit undeclared prop ref trigger
    const propModelResolver = createMemoryResolver({
      '/proj/src/components/TodoChild.vue': `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
const { items } = defineProps<{ items: Array<{ done: boolean }> }>()
const log = ref(0)
watch(() => items.length, (n) => { log.value = n })
const visible = computed(() => items.filter(Boolean))
</script>
<template><ul><li v-for="t in visible"><input type="checkbox" v-model="t.done" /></li></ul><span>{{ log }}</span></template>`,
      '/proj/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import TodoChild from '../components/TodoChild.vue'
const rows = ref([{ done: false }])
function add() { rows.value = [...rows.value, { done: true }] }
</script>
<template><main><TodoChild :items="rows" /><button @click="add">+</button></main></template>`,
    })
    const propModelPage = await compilePage({
      entryFile: '/proj/src/pages/index.vue',
      resolver: propModelResolver,
      format: false,
    })
    const childJs = propModelPage.scripts.find((s) =>
      s.fileName.includes('components/todo-child.js'),
    )!.code
    expect(childJs).not.toMatch(/\bitems\.value\b/)

    // 2. Parenthesized TS assertions, typed v-for default params, loop/if head ref mutations, and foreignObject
    const exprRes = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(3)
const label = ref<string | null>('')
const fallback = 'ok'
const items = ['a', 'b']
function runLoops() {
  for (label.value of items) {}
  for (let i = 0; i < 2; i++, count.value++) {}
  if ((label.value = 'done')) {}
}
</script>
<template>
  <div>
    <span class="math">{{ (count + 1)! * 2 }}</span>
    <span class="or">{{ (label || fallback)!.toUpperCase() }}</span>
    <span class="iife">{{ (() => ({ a: count })!)().a }}</span>
    <ul><li v-for="(item: string = 'def') in items">{{ item }}</li></ul>
    <svg v-if="count > 0"><foreignObject><div class="fo-html">{{ label }}</div></foreignObject></svg>
    <button type="button" @click="runLoops">Run</button>
  </div>
</template>`,
      'ExprAndLoops.vue',
      { format: false },
    )
    expect(exprRes.html).toContain('<span class="math" data-ref="expr-and-loops-span-1">8</span>')
    expect(exprRes.js).toContain('(count + 1) * 2')
    expect(exprRes.js).toContain('(label || "ok").toUpperCase()')
    expect(exprRes.js).toContain('(() => ({ a: count }))().a')
    expect(exprRes.js.match(/updateCount\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
    expect(exprRes.js.match(/updateLabel\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
    expect(exprRes.js).toContain(
      `document.createElementNS('http://www.w3.org/2000/svg', "foreignObject")`,
    )
    expect(exprRes.js).toContain(`document.createElement("div")`)

    // 3. Typed scoped slot destructuring
    const slotResolver = createMemoryResolver({
      '/proj/src/components/Box.vue': `<template><div><slot label="hello" /></div></template>`,
      '/proj/src/pages/index.vue': `<script setup lang="ts">
import Box from '../components/Box.vue'
</script>
<template><Box><template #default="{ label }: { label: string }"><b>{{ label }}</b></template></Box></template>`,
    })
    const slotPage = await compilePage({
      entryFile: '/proj/src/pages/index.vue',
      resolver: slotResolver,
      format: false,
    })
    expect(slotPage.html).toContain('<b>hello</b>')
  })
})
