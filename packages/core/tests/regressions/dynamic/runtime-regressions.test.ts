import { describe, expect, it } from 'vitest'
import type { MiniDocument } from '../../reliability/dom-harness.js'
import {
  assertDualModeParity,
  mountCompiledPage,
  mountCompiledSfc,
} from '../../reliability/helpers/compile-runner.js'

const PAGE = '/src/pages/index.vue'
const COUNTER = '/src/pages/Counter.vue'

function texts(doc: MiniDocument, selector: string): string[] {
  return Array.from(doc.querySelectorAll(selector), (el) => el.textContent.trim())
}

describe('dynamic block runtime regressions', () => {
  it.each([
    ['top-level', '<ul><li v-for="{ id, name } in items" :key="id">{{ name }}</li></ul>'],
    [
      'inside v-if',
      '<ul v-if="show"><li v-for="{ id, name } in items" :key="id">{{ name }}</li></ul>',
    ],
  ])('updates destructured keyed rows (%s)', async (_label, list) => {
    const source = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const items = ref([{ id: 1, name: 'a' }, { id: 2, name: 'b' }])
function rename() { items.value = [{ id: 1, name: 'x' }, { id: 2, name: 'b' }] }
</script><template><div><button @click="rename">r</button>${list}</div></template>`
    await assertDualModeParity(source, (doc) => {
      doc.querySelector('button')!.click()
      expect(texts(doc, 'li')).toEqual(['x', 'b'])
    })
  })

  it.each([
    ['keyed', '<Counter v-for="it in items" :key="it.id" />'],
    ['unkeyed', '<Counter v-for="it in items" />'],
  ])('mounts %s stateful children nested in v-if', async (_label, list) => {
    const { doc, html } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Counter from './Counter.vue'
const show = ref(true)
const items = ref([{ id: 1 }, { id: 2 }])
</script><template><section v-if="show">${list}</section></template>`,
      [COUNTER]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script><template><button class="c" @click="inc">{{ n }}</button></template>`,
    })
    expect(html).toContain('>0</button>')
    expect(texts(doc, '.c')).toEqual(['0', '0'])
    doc.querySelectorAll('.c')[0]!.click()
    expect(texts(doc, '.c')).toEqual(['1', '0'])
  })

  it('keeps unkeyed child instances when the child setup reads its own ref', async () => {
    const { doc } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Counter from './Counter.vue'
const items = ref([{ label: 'a' }])
function add() { items.value.push({ label: 'b' }) }
</script><template><div><button class="add" @click="add">+</button><p><Counter v-for="it in items" :label="it.label" /></p></div></template>`,
      [COUNTER]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { label } = defineProps<{ label: string }>()
const n = ref(0)
const initial = n.value
function inc() { n.value = initial + n.value + 1 }
</script><template><button class="c" @click="inc">{{ label }}{{ n }}</button></template>`,
    })
    const first = doc.querySelector('.c')!
    first.click()
    expect(texts(doc, '.c')).toEqual(['a1'])
    doc.querySelector('.add')!.click()
    expect(texts(doc, '.c')).toEqual(['a1', 'b0'])
    expect(doc.querySelector('.c') === first).toBe(true)
  })

  it('re-evaluates probed v-if branches after a top-level write', async () => {
    const { doc } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { useX } from '../composables/useX'
const { n } = useX()
n.value = 0
</script><template><div><p>{{ n }}</p><b v-if="n > 1">big</b><i v-else>small</i></div></template>`,
      '/src/composables/useX.ts': `import { ref } from '@vue-static-template/core/reactivity'
export function useX() {
  const n = ref(3)
  return { n }
}`,
    })
    expect(texts(doc, 'p')).toEqual(['0'])
    expect(texts(doc, 'b')).toEqual([])
    expect(texts(doc, 'i')).toEqual(['small'])
  })

  it('imports every reactivity helper used by the page when an array ref is unused', async () => {
    const { doc } = await mountCompiledSfc(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const rows = ref([1, 2])
const c = ref(0)
function inc() { c.value++ }
</script><template><button @click="inc">{{ c }}</button></template>`)
    doc.querySelector('button')!.click()
    expect(texts(doc, 'button')).toEqual(['1'])
  })

  it('omits unreachable __hydrate_* closures from the non-adopt create branch of keyed v-for inside v-if', async () => {
    const source = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const items = ref([{ id: 1, name: 'a' }, { id: 2, name: 'b' }])
function toggle() { show.value = !show.value }
function add() { items.value.push({ id: 3, name: 'c' }) }
</script><template><div><button class="t" @click="toggle">t</button><button class="a" @click="add">a</button><ul v-if="show"><li v-for="it in items" :key="it.id">{{ it.name }}</li></ul></div></template>`

    const { doc, js } = await mountCompiledSfc(source, '/src/KeyedInIf.vue')
    // Both __hydrate_* and __create_* are emitted once and shared across adopt/create arms
    expect(js.match(/const __hydrate___kState\d+\s*=/g) ?? []).toHaveLength(1)
    expect(js.match(/const __create___kState\d+\s*=/g) ?? []).toHaveLength(1)
    // Shared runner passes hydrate closure only when __hyd is true, and null, 0 on create
    expect(js).toContain('__hyd ? __hydrate___kState1 : null, __hyd ? 1 : 0, false)')

    // Initial SSR hydration + live append + toggle off/on (fresh create branch) all work cleanly
    expect(texts(doc, 'li')).toEqual(['a', 'b'])
    doc.querySelector('.a')!.click()
    expect(texts(doc, 'li')).toEqual(['a', 'b', 'c'])
    doc.querySelector('.t')!.click()
    expect(texts(doc, 'li')).toEqual([])
    doc.querySelector('.t')!.click()
    expect(texts(doc, 'li')).toEqual(['a', 'b', 'c'])
  })

  it('keeps let scalar bindings initialized from refs directly assignable in v-model', async () => {
    const { doc, js } = await mountCompiledSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref(['a', 'b'])
let selected = items.value[0]
</script>
<template>
  <div>
    <input class="s" v-model="selected" />
    <span class="so">{{ selected }}</span>
  </div>
</template>`,
      '/src/LetScalarModel.vue',
    )
    expect(js).not.toContain('selected.value =')
    expect((doc.querySelector('.s') as { value?: string }).value).toBe('a')
    doc.querySelector('.s')!.typeInput('b')
    expect((doc.querySelector('.s') as { value?: string }).value).toBe('b')
  })
})
