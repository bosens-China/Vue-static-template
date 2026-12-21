import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import { createMemoryResolver } from '../helpers.js'
import {
  assertDualModeParity,
  mountCompiledPage,
  mountCompiledSfc,
} from './helpers/compile-runner.js'

describe('Item 02: Scope-aware identifier hygiene & collision disambiguation', () => {
  it('disambiguates update functions, computed getters, element vars, __init flags, render helpers, and DOM helpers', async () => {
    const log: string[] = []
    const sfc = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const open = ref(true)
const double = computed(() => count.value * 2)

// Occupy primary AND secondary compiler-generated names in user scope
const updateCount2 = 'occupied'
const buttonEl = 'occupied-el'
const __init1 = 'occupied-init'
function updateCount() {
  log.push('user-updateCount:' + updateCount2 + ':' + buttonEl + ':' + __init1)
  count.value += 1
}
function getDouble(v: number) {
  return 'user-getDouble:' + v
}
function renderIf1(v: number) {
  return 'user-renderIf1:' + v
}
function renderList1(v: number) {
  return 'user-renderList1:' + v
}
function __toClass(v: number) {
  return 'user-toClass:' + v
}
</script>
<template>
  <section :class="{ active: open }">
    <p class="val">{{ count }}|{{ double }}|{{ getDouble(count) }}|{{ renderIf1(count) }}|{{ renderList1(count) }}|{{ __toClass(count) }}</p>
    <div v-if="open"><span>branch:{{ count }}</span></div>
    <ul><li v-for="n in count">{{ n }}</li></ul>
    <button class="trigger" @click="updateCount">Bump</button>
  </section>
</template>`

    const app = await mountCompiledSfc(sfc, '/src/CollisionErased.vue', { log })
    expect(parseScriptAst(app.js).error).toBeNull()
    expect(app.npmImports).toEqual([])
    expect(app.js).toContain('function updateCount3()')
    expect(app.js).toContain('getDouble2()')
    expect(app.js).toContain('function renderIf2(')
    expect(app.js).toContain('function renderList2(')
    expect(app.js).toContain('function __toClass2(')

    expect(app.doc.querySelector('.val')!.textContent).toBe(
      '1|2|user-getDouble:1|user-renderIf1:1|user-renderList1:1|user-toClass:1',
    )

    // Clicking once invokes user updateCount() ONCE and updates DOM cleanly
    app.doc.querySelector('.trigger')!.click()
    expect(log).toEqual(['user-updateCount:occupied:occupied-el:occupied-init'])
    expect(app.doc.querySelector('.val')!.textContent).toBe(
      '2|4|user-getDouble:2|user-renderIf1:2|user-renderList1:2|user-toClass:2',
    )
    expect(app.doc.querySelectorAll('li').map((n) => n.textContent)).toEqual(['1', '2'])
  })

  it('aliases reactivity runtime imports when user declares effect/unref/watch helpers in signal mode', async () => {
    const calls: string[] = []
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const items = ref(['a'])
const label = ref('ok')
function effect(tag: string) {
  calls.push('effect:' + tag)
  return tag
}
function unref(tag: string) {
  return 'u:' + tag
}
function add() {
  effect('clicked')
  items.value.push('b')
}
</script>
<template>
  <div>
    <p class="helper">{{ unref(label) }}</p>
    <ul><li v-for="x in items" :key="x">{{ x }}</li></ul>
    <button class="add" @click="add">Add</button>
  </div>
</template>`

    const app = await mountCompiledSfc(sfc, '/src/SignalImportHygiene.vue', { calls })
    expect(parseScriptAst(app.js).error).toBeNull()
    expect(app.js).toMatch(/effect as __effect/)
    expect(app.js).toMatch(/unref as __unref/)
    expect(app.doc.querySelector('.helper')!.textContent).toBe('u:ok')
    expect(app.doc.querySelectorAll('li').map((n) => n.textContent)).toEqual(['a'])

    app.doc.querySelector('.add')!.click()
    expect(calls).toEqual(['effect:clicked'])
    expect(app.doc.querySelectorAll('li').map((n) => n.textContent)).toEqual(['a', 'b'])
  })

  it('prevents loop temp var, DOM el*, and event parameter collisions inside nested v-for scopes', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(2)
const picked = ref('')
function record(loopEvent: number, fragVal: number, el1Val: number, domType: string) {
  picked.value = [loopEvent, fragVal, el1Val, domType].join(':')
}
</script>
<template>
  <div>
    <output class="picked">{{ picked }}</output>
    <section v-for="event in count">
      <div v-for="frag in count">
        <button
          v-for="el1 in 1"
          class="cell"
          @click="record(event, frag, el1, $event.type)"
        >{{ event }}-{{ frag }}-{{ el1 }}</button>
      </div>
    </section>
  </div>
</template>`

    await assertDualModeParity(sfc, (doc) => {
      const btns = doc.querySelectorAll('.cell')
      expect(btns.map((b) => b.textContent)).toEqual(['1-1-1', '1-2-1', '2-1-1', '2-2-1'])
      btns[2]!.click()
      expect(doc.querySelector('.picked')!.textContent).toBe('2:1:1:click')
    })
  })

  it('disambiguates multi-instance child component init imports & handles and produces deterministic output', async () => {
    const files = {
      '/src/components/CounterBox.vue': `<script setup lang="ts">
const { value = 0, label = '' } = defineProps<{ value?: number; label?: string }>()
</script>
<template><div class="cbox">{{ label }}:{{ value }}</div></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import CounterBox from '../components/CounterBox.vue'

const a = ref(10)
const b = ref(20)
const __child1 = 'taken-handle'
function initCounterBox(v: number) {
  return __child1 + ':' + v
}
function bumpA() {
  a.value += 1
}
function bumpB() {
  b.value += 5
}
</script>
<template>
  <main>
    <p class="user">{{ initCounterBox(a) }}</p>
    <CounterBox label="A" :value="a" />
    <CounterBox label="B" :value="b" />
    <button class="ba" @click="bumpA">+A</button>
    <button class="bb" @click="bumpB">+B</button>
  </main>
</template>`,
    }

    const app = await mountCompiledPage(files)
    expect(app.js).toContain('initCounterBox as initCounterBox2')
    expect(app.doc.querySelector('.user')!.textContent).toBe('taken-handle:10')
    expect(app.doc.querySelectorAll('.cbox').map((n) => n.textContent)).toEqual(['A:10', 'B:20'])

    app.doc.querySelector('.ba')!.click()
    expect(app.doc.querySelectorAll('.cbox').map((n) => n.textContent)).toEqual(['A:11', 'B:20'])

    app.doc.querySelector('.bb')!.click()
    expect(app.doc.querySelectorAll('.cbox').map((n) => n.textContent)).toEqual(['A:11', 'B:25'])

    // Determinism across repeated builds
    const resolver = createMemoryResolver(files)
    const build1 = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const build2 = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(build1.html).toBe(build2.html)
    expect(build1.scripts).toEqual(build2.scripts)

    const sfc1 = await compileSfc(files['/src/components/CounterBox.vue'], '/src/CounterBox.vue')
    const sfc2 = await compileSfc(files['/src/components/CounterBox.vue'], '/src/CounterBox.vue')
    expect(sfc1.js).toBe(sfc2.js)
  })
})
