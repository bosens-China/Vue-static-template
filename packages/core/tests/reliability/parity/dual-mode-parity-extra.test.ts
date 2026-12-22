import { describe, expect, it } from 'vitest'
import {
  assertDualModeParity,
  forceSignalSfc,
  mountCompiledSfc,
  snapshotDom,
} from '../helpers/compile-runner.js'

describe('Dual-mode differential parity (0 B erasure vs forced signal runtime)', () => {
  it('triple consecutive mutations in one handler yield identical DOM and derived values', async () => {
    const sfc = `<script setup lang="ts">
const count = ref(0)
const doubled = computed(() => count.value * 2)
function triple() {
  count.value++
  count.value++
  count.value++
}
</script>
<template>
  <span class="val">{{ count }}:{{ doubled }}</span>
  <button class="btn" @click="triple">+3</button>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      expect(doc.querySelector('.val')!.textContent).toBe('0:0')
      doc.querySelector('.btn')!.click()
      expect(doc.querySelector('.val')!.textContent).toBe('3:6')
      doc.querySelector('.btn')!.click()
      expect(doc.querySelector('.val')!.textContent).toBe('6:12')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('event trigger counts match across @click, @click.once, and @input', async () => {
    const sfc = `<script setup lang="ts">
const clicks = ref(0)
const onceClicks = ref(0)
const inputs = ref(0)
function onClick() {
  clicks.value++
}
function onOnce() {
  onceClicks.value++
}
function onInput() {
  inputs.value++
}
</script>
<template>
  <button class="c" @click="onClick">c</button>
  <button class="o" @click.once="onOnce">o</button>
  <input class="i" @input="onInput" />
  <p class="out">{{ clicks }}:{{ onceClicks }}:{{ inputs }}</p>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      doc.querySelector('.c')!.click()
      doc.querySelector('.c')!.click()
      doc.querySelector('.o')!.click()
      doc.querySelector('.o')!.click()
      doc.querySelector('.i')!.typeInput('a')
      doc.querySelector('.i')!.typeInput('ab')
      expect(doc.querySelector('.out')!.textContent).toBe('2:1:2')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('dynamic v-if useTemplateRef binds and clears synchronously in both modes', async () => {
    const sfc = `<script setup lang="ts">
const show = ref(false)
const panel = useTemplateRef('panel')
const status = ref('init')
function toggle() {
  show.value = !show.value
  status.value = panel.value ? 'present:' + panel.value.tagName : 'null'
}
</script>
<template>
  <section v-if="show" ref="panel" class="panel">ok</section>
  <button class="toggle" @click="toggle">t</button>
  <span class="status">{{ status }}</span>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      expect(doc.querySelector('.panel')).toBeNull()
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).not.toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('present:SECTION')
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('null')
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).not.toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('present:SECTION')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('preserves form input node identity, value, and caret selection across unrelated updates', async () => {
    const sfc = `<script setup lang="ts">
const draft = ref('hello world')
const badge = ref(0)
function bump() {
  badge.value++
}
</script>
<template>
  <input class="field" v-model="draft" />
  <textarea class="area" v-model="draft"></textarea>
  <span class="badge">{{ badge }}</span>
  <button class="bump" @click="bump">+</button>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      const input = doc.querySelector('.field')!
      const area = doc.querySelector('.area')!
      input.focus()
      input.typeInput('abcde', 2)
      doc.querySelector('.bump')!.click()
      expect(doc.querySelector('.field')).toBe(input)
      expect(doc.querySelector('.area')).toBe(area)
      expect(input.value).toBe('abcde')
      expect(input.selectionStart).toBe(2)
      expect(input.selectionEnd).toBe(2)
      expect(doc.activeElement).toBe(input)
      expect(doc.querySelector('.badge')!.textContent).toBe('1')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('propagates thrown handler exceptions identically and leaves subsequent clicks functional', async () => {
    const sfc = `<script setup lang="ts">
const count = ref(0)
const failed = ref(false)
function maybeBoom() {
  count.value++
  if (count.value === 1) {
    failed.value = true
    throw new Error('handler-boom')
  }
}
</script>
<template>
  <button class="go" @click="maybeBoom">{{ count }}:{{ failed }}</button>
</template>`

    const autoApp = await mountCompiledSfc(sfc)
    const signalApp = await mountCompiledSfc(forceSignalSfc(sfc))
    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])

    expect(() => autoApp.doc.querySelector('.go')!.click()).toThrow('handler-boom')
    expect(() => signalApp.doc.querySelector('.go')!.click()).toThrow('handler-boom')
    expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))

    autoApp.doc.querySelector('.go')!.click()
    signalApp.doc.querySelector('.go')!.click()
    expect(autoApp.doc.querySelector('.go')!.textContent).toBe('2:true')
    expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))
  })

  it('renders, switches branches, reorders, and cleans up <template v-for :key> containing direct v-if / v-else in both erased and signal modes', async () => {
    // 1. Signal mode (array of items with ellipsis vs button, plus nested inside v-if)
    const pagerSfc = `<script setup lang="ts">
const show = ref(true)
const current = ref(1)
const items = ref<Array<{ key: string; type: 'page' | 'ellipsis'; page: number }>>([
  { key: 'k1', type: 'page', page: 1 },
  { key: 'k2', type: 'ellipsis', page: 0 },
  { key: 'k3', type: 'page', page: 5 },
])
function go(p: number) {
  current.value = p
}
function mutate() {
  // Same key 'k2' flips v-if -> v-else, 'k1' flips v-else -> v-if, and order changes
  items.value = [
    { key: 'k3', type: 'page', page: 5 },
    { key: 'k2', type: 'page', page: 2 },
    { key: 'k1', type: 'ellipsis', page: 0 },
  ]
}
function toggleShow() {
  show.value = !show.value
}
</script>
<template>
  <nav class="top">
    <template v-for="item in items" :key="item.key">
      <span v-if="item.type === 'ellipsis'" class="ell">…</span>
      <button v-else class="pg" @click="go(item.page)">{{ item.page }}</button>
    </template>
  </nav>
  <div v-if="show" class="nested">
    <template v-for="item in items" :key="item.key">
      <span v-if="item.type === 'ellipsis'" class="nell">…</span>
      <button v-else class="npg" @click="go(item.page)">{{ item.page }}</button>
    </template>
  </div>
  <span class="cur">{{ current }}</span>
  <button class="mut" @click="mutate">m</button>
  <button class="tog" @click="toggleShow">t</button>
</template>`

    const app = await mountCompiledSfc(pagerSfc)
    expect(app.js).not.toContain('__mountHost')
    // Signal mode defers initial __syncSub1() to effect(__sync) instead of calling it before let __pv
    expect(app.js).not.toMatch(/\}\n\s*__syncSub1\(\)\n\s*let __pv/)
    expect(app.doc.querySelectorAll('.top .pg').map((b) => b.textContent)).toEqual(['1', '5'])
    expect(app.doc.querySelectorAll('.top .ell')).toHaveLength(1)
    expect(app.doc.querySelectorAll('.nested .npg').map((b) => b.textContent)).toEqual(['1', '5'])

    app.doc.querySelectorAll('.top .pg')[1]!.click()
    expect(app.doc.querySelector('.cur')!.textContent).toBe('5')

    app.doc.querySelector('.mut')!.click()
    expect(app.doc.querySelectorAll('.top .pg').map((b) => b.textContent)).toEqual(['5', '2'])
    expect(app.doc.querySelectorAll('.top .ell')).toHaveLength(1)
    expect(app.doc.querySelectorAll('.nested .npg').map((b) => b.textContent)).toEqual(['5', '2'])
    app.doc.querySelectorAll('.top .pg')[1]!.click()
    expect(app.doc.querySelector('.cur')!.textContent).toBe('2')

    app.doc.querySelector('.tog')!.click()
    expect(app.doc.querySelector('.nested')).toBeNull()

    // 2. Erased mode parity: scalar refs + keyed <template v-for :key> with direct v-if / v-else
    const erasedSfc = `<script setup lang="ts">
const total = ref(3)
const active = ref(1)
function pick(n: number) {
  active.value = n
}
function grow() {
  total.value = 4
}
</script>
<template>
  <div class="bar">
    <template v-for="n in total" :key="n">
      <strong v-if="n === active" class="on">{{ n }}</strong>
      <button v-else class="off" @click="pick(n)">{{ n }}</button>
    </template>
  </div>
  <button class="grow" @click="grow">+</button>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(erasedSfc, (doc) => {
      expect(doc.querySelectorAll('.on').map((n) => n.textContent)).toEqual(['1'])
      expect(doc.querySelectorAll('.off').map((n) => n.textContent)).toEqual(['2', '3'])
      doc.querySelectorAll('.off')[0]!.click()
      expect(doc.querySelectorAll('.on').map((n) => n.textContent)).toEqual(['2'])
      expect(doc.querySelectorAll('.off').map((n) => n.textContent)).toEqual(['1', '3'])
      doc.querySelector('.grow')!.click()
      expect(doc.querySelectorAll('.off').map((n) => n.textContent)).toEqual(['1', '3', '4'])
    })
    expect(autoApp.js).not.toContain('__mountHost')
    expect(autoApp.npmImports).toEqual(['@vue-static-template/core/dom'])
    expect(signalApp.npmImports).toContain('@vue-static-template/core/reactivity')
  })

  it('handles initially-hidden v-if rows, top-level SSR text cleanup, nested keyed v-for inside v-if, and top-level nested keyed v-for reorder', async () => {
    // 1. Initial all-false v-if inside keyed <template v-for> + top-level text cleanup
    const sfc1 = `<script setup lang="ts">
const items = ref([
  { id: 'a', show: false, label: 'Alpha' },
  { id: 'b', show: false, label: 'Beta' },
])
function revealFirst() {
  items.value[0]!.show = true
}
function rename() {
  items.value = [{ id: 'a', show: true, label: 'Updated' }]
}
</script>
<template>
  <div class="hidden-rows"><template v-for="it in items" :key="it.id"><span v-if="it.show" class="vis">{{ it.id }}</span></template></div>
  <div class="text-rows"><template v-for="it in items" :key="it.id">• {{ it.label }} </template></div>
  <button class="rev" @click="revealFirst">r</button>
  <button class="ren" @click="rename">n</button>
</template>`

    const app1 = await mountCompiledSfc(sfc1)
    expect(app1.doc.querySelectorAll('.vis')).toHaveLength(0)
    app1.doc.querySelector('.rev')!.click()
    expect(app1.doc.querySelectorAll('.vis').map((n) => n.textContent)).toEqual(['a'])
    app1.doc.querySelector('.ren')!.click()
    expect(app1.doc.querySelector('.text-rows')!.textContent.trim()).toBe('• Updated')

    // 2. Nested keyed v-for inside v-if inside keyed <template v-for> + top-level nested keyed v-for reorder
    const sfc2 = `<script setup lang="ts">
const groups = ref([
  { id: 'g1', open: true, items: [{ id: 'x1', name: 'X1' }] },
  { id: 'g2', open: false, items: [] as Array<{ id: string; name: string }> },
])
function populateAndReorder() {
  groups.value[1]!.open = true
  groups.value[1]!.items = [{ id: 'y1', name: 'Y1' }]
  groups.value = [groups.value[1]!, groups.value[0]!]
}
</script>
<template>
  <section class="if-keyed">
    <template v-for="g in groups" :key="g.id">
      <div v-if="g.open" class="grp"><ul><li v-for="x in g.items" :key="x.id">{{ x.name }}</li></ul></div>
    </template>
  </section>
  <section class="direct-keyed">
    <template v-for="g in groups" :key="g.id">
      <b v-for="x in g.items" :key="x.id" class="dk">{{ x.name }}</b>
      <i class="tail">{{ g.id }}</i>
    </template>
  </section>
  <button class="go" @click="populateAndReorder">go</button>
</template>`

    const app2 = await mountCompiledSfc(sfc2)
    expect(app2.doc.querySelectorAll('.if-keyed li').map((n) => n.textContent)).toEqual(['X1'])
    expect(app2.doc.querySelector('.direct-keyed')!.children.map((n) => n.textContent)).toEqual([
      'X1',
      'g1',
      'g2',
    ])

    app2.doc.querySelector('.go')!.click()
    expect(app2.doc.querySelectorAll('.if-keyed li').map((n) => n.textContent)).toEqual([
      'Y1',
      'X1',
    ])
    expect(app2.doc.querySelector('.direct-keyed')!.children.map((n) => n.textContent)).toEqual([
      'Y1',
      'g2',
      'X1',
      'g1',
    ])
  })
})
