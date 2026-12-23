import { describe, expect, it, vi } from 'vitest'
import { compilePage, compileSfc } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'
import {
  assertDualModeParity,
  forceSignalSfc,
  mountCompiledPage,
  mountCompiledSfc,
} from '../../reliability/helpers/compile-runner.js'

const CODE_COPY_SFC = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const copied = ref(false)
function copy() { copied.value = !copied.value }
</script>
<template><button class="copy-btn" type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button></template>`

const LIKE_BUTTON_SFC = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { id, label = 'Like' } = defineProps<{ id: number; label?: string }>()
const likes = ref(0)
const status = ref('')
function like() { likes.value++; status.value = label + ' #' + id + ': ' + likes.value }
</script>
<template><button class="like-btn" type="button" :data-like-id="id" @click="like">{{ status || (label + ' #' + id + ': 0') }}</button></template>`

describe('Static v-for repeated interactive child component batch initialization', () => {
  it('batches 20 repeated zero-prop <CodeCopy /> into a compact numeric range loop with safeMount isolation', async () => {
    const pageSfc = `<script setup lang="ts">
import CodeCopy from '../components/CodeCopy.vue'
const blocks = Array.from({ length: 20 }, (_, i) => 'code-' + (i + 1))
</script>
<template><main><div v-for="b in blocks" class="block"><pre>{{ b }}</pre><CodeCopy /></div></main></template>`

    const app = await mountCompiledPage({
      '/src/components/CodeCopy.vue': CODE_COPY_SFC,
      '/src/pages/index.vue': pageSfc,
    })

    expect(app.js).toMatch(/for \(let __i = 1; __i <= 20; __i\+\+\)/)
    expect(app.js).toContain('safeMount(')
    expect(app.js).not.toContain('[data-c="code-copy-10"]')
    const unrolledSize =
      20 *
      `safeMount('CodeCopy', () => initCodeCopy(document.querySelector('[data-c="code-copy-10"]')))\n`
        .length
    expect(app.js.length).toBeLessThan(unrolledSize * 0.4)

    const btns = app.doc.querySelectorAll('.copy-btn')
    expect(btns).toHaveLength(20)
    btns[0]!.click()
    btns[19]!.click()
    expect([btns[0]!.textContent, btns[1]!.textContent, btns[19]!.textContent]).toEqual([
      'Copied',
      'Copy',
      'Copied',
    ])

    const flakyCopySfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
if ((globalThis as { __mountIdx: () => number }).__mountIdx() === 7) throw new Error('boom-7')
function inc() { count.value++ }
</script>
<template><button class="flaky-btn" @click="inc">{{ count }}</button></template>`

    let seq = 0
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const g = globalThis as { __mountIdx?: () => number; reportError?: unknown }
    const prevReport = g.reportError
    const reportSpy = vi.fn()
    g.__mountIdx = () => ++seq
    g.reportError = reportSpy
    try {
      const flakyApp = await mountCompiledPage({
        '/src/components/CodeCopy.vue': flakyCopySfc,
        '/src/pages/index.vue': pageSfc,
      })
      const flakyBtns = flakyApp.doc.querySelectorAll('.flaky-btn')
      expect(flakyBtns).toHaveLength(20)
      expect(errSpy).toHaveBeenCalledTimes(1)
      expect(reportSpy).toHaveBeenCalledTimes(1)
      for (const idx of [5, 6, 7, 19]) flakyBtns[idx]!.click()
      expect([5, 6, 7, 19].map((i) => flakyBtns[i]!.textContent)).toEqual(['1', '0', '1', '1'])
    } finally {
      errSpy.mockRestore()
      delete g.__mountIdx
      g.reportError = prevReport
    }
  })

  it('batches 10 static-prop <LikeButton :id="n" /> into a tuple table + loop and runs identically', async () => {
    const app = await mountCompiledPage({
      '/src/components/LikeButton.vue': LIKE_BUTTON_SFC,
      '/src/pages/index.vue': `<script setup lang="ts">
import LikeButton from '../components/LikeButton.vue'
const posts = Array.from({ length: 10 }, (_, i) => ({ id: i + 101 }))
</script>
<template><main><article v-for="p in posts"><LikeButton :id="p.id" /></article></main></template>`,
    })

    expect(app.js).toContain('const __items = [')
    expect(app.js).toContain('for (const [__id, __p] of __items)')
    expect(app.js.match(/safeMount\(/g)).toHaveLength(1)

    const btns = app.doc.querySelectorAll('.like-btn')
    expect(btns).toHaveLength(10)
    btns[0]!.click()
    btns[9]!.click()
    btns[9]!.click()
    expect([btns[0]!.textContent, btns[4]!.textContent, btns[9]!.textContent]).toEqual([
      'Like #101: 1',
      'Like #105: 0',
      'Like #110: 2',
    ])
  })

  it('batches interleaved and non-sequential groups while leaving small (< 4) and dynamic groups direct', async () => {
    const interleaved = await mountCompiledPage({
      '/src/components/CodeCopy.vue': CODE_COPY_SFC,
      '/src/components/LikeButton.vue': LIKE_BUTTON_SFC,
      '/src/pages/index.vue': `<script setup lang="ts">
import CodeCopy from '../components/CodeCopy.vue'
import LikeButton from '../components/LikeButton.vue'
const rows = [1, 2, 3, 4, 5]
</script>
<template><section><div v-for="n in rows"><CodeCopy /><LikeButton :id="n" /></div></section></template>`,
    })
    expect(interleaved.js).toMatch(/for \(let __i = 1; __i <= 5; __i\+\+\)/)
    expect(interleaved.js).toContain('for (const [__id, __p] of __items)')
    interleaved.doc.querySelectorAll('.copy-btn')[2]!.click()
    interleaved.doc.querySelectorAll('.like-btn')[3]!.click()
    expect(interleaved.doc.querySelectorAll('.copy-btn')[2]!.textContent).toBe('Copied')
    expect(interleaved.doc.querySelectorAll('.like-btn')[3]!.textContent).toBe('Like #4: 1')

    const smallRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      format: false,
      resolver: createMemoryResolver({
        '/src/components/CodeCopy.vue': CODE_COPY_SFC,
        '/src/components/LikeButton.vue': LIKE_BUTTON_SFC,
        '/src/pages/index.vue': `<script setup lang="ts">
import CodeCopy from '../components/CodeCopy.vue'
import LikeButton from '../components/LikeButton.vue'
const nums = [1, 2, 3]
</script>
<template><div><CodeCopy v-for="n in nums" /><LikeButton v-for="n in nums" :id="n" /></div></template>`,
      }),
    })
    const smallJs = smallRes.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!.code
    expect(smallJs).not.toContain('for (')
    expect(smallJs).not.toContain('__items')
    expect(smallJs).toContain('[data-c="code-copy-1"]')
    expect(smallJs).toContain('[data-c="like-button-3"]')

    const gapRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      format: false,
      resolver: createMemoryResolver({
        '/src/components/LikeButton.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { id = 0 } = defineProps<{ id?: number }>()
const likes = ref(0)
function like() { likes.value += id + 1 }
</script>
<template><button class="like-btn" @click="like">{{ id }}:{{ likes }}</button></template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LikeButton from '../components/LikeButton.vue'
const dynId = ref(99)
</script>
<template><div><LikeButton /><LikeButton /><LikeButton :id="dynId" /><LikeButton /><LikeButton /></div></template>`,
      }),
    })
    const gapJs = gapRes.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))!.code
    expect(gapJs).toContain(
      'for (const __id of ["like-button-1", "like-button-2", "like-button-4", "like-button-5"])',
    )
    expect(gapJs).toContain('[data-c="like-button-3"]')
  })
})

describe('Dynamic v-for complex static skeleton <template> + cloneNode(true)', () => {
  it('hoists lazy <template> clone for >= 4 element keyed rows with scoped CSS, SSR adopt, append, update, and LIS reorder', async () => {
    const picked: string[] = []
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
interface Card { id: string; title: string; tag: string; active: boolean; note: string }
const cards = ref<Card[]>([
  { id: 'a', title: 'Alpha', tag: 'core', active: true, note: 'n1' },
  { id: 'b', title: 'Beta', tag: 'ui', active: false, note: 'n2' },
])
const suffix = ref('!')
function addCard() { cards.value.push({ id: 'c', title: 'Gamma', tag: 'new', active: true, note: 'n3' }) }
function addFourth() { cards.value.push({ id: 'd', title: 'Delta', tag: 'extra', active: false, note: 'n4' }) }
function updateFirst() { cards.value[0]!.title = 'Alpha-2'; cards.value[0]!.active = false; suffix.value = '?' }
function reverseCards() { cards.value.reverse() }
function pick(c: Card, i: number) { picked.push(i + ':' + c.id + ':' + c.title) }
</script>
<template>
  <section class="wrap">
    <div class="grid">
      <article v-for="(c, i) in cards" :key="c.id" class="card" :class="{ active: c.active }" :data-id="c.id">
        <header class="head"><h3 class="title">{{ c.title }}</h3><span class="badge">Tag: {{ c.tag }}{{ suffix }}</span></header>
        <div class="meta">Item {{ i }}: <strong class="note-out">{{ c.note }}</strong></div>
        <footer class="foot"><input class="note-in" v-model="c.note" /><button class="pick-btn" type="button" @click="pick(c, i)">Pick</button></footer>
      </article>
    </div>
    <button class="add" @click="addCard">Add</button>
    <button class="add4" @click="addFourth">Add4</button>
    <button class="upd" @click="updateFirst">Update</button>
    <button class="rev" @click="reverseCards">Reverse</button>
  </section>
</template>
<style scoped>.card { border: 1px solid #ccc; } .title { font-weight: 700; } .badge { color: #06c; }</style>`

    for (const src of [sfc, forceSignalSfc(sfc)]) {
      picked.length = 0
      const { doc, js } = await mountCompiledSfc(src, '/src/ComplexCards.vue', { picked })
      const scopeAttr = 'data-v-complex-cards'

      expect(js).toContain("document.createElement('template')")
      expect(js).toContain('.content.firstElementChild.cloneNode(true)')
      expect(js).not.toContain('document.createElement("article")')
      expect(js).toContain(scopeAttr)
      expect(doc.createElementCalls).toBe(1)

      const [cardA, cardB] = doc.querySelectorAll('.card') as [
        NonNullable<ReturnType<typeof doc.querySelector>>,
        NonNullable<ReturnType<typeof doc.querySelector>>,
      ]
      const inputB = cardB.querySelector('.note-in')!
      doc.querySelector('.add')!.click()
      doc.querySelector('.add4')!.click()
      expect(doc.createElementCalls).toBe(1)

      const cardC = doc.querySelectorAll('.card')[2]!
      expect(cardC.hasAttribute(scopeAttr)).toBe(true)
      expect(cardC.querySelector('.title')!.hasAttribute(scopeAttr)).toBe(true)
      expect(cardC.querySelector('.title')!.textContent).toBe('Gamma')
      expect(cardC.querySelector('.badge')!.textContent).toBe('Tag: new!')
      expect(cardC.querySelector('.meta')!.textContent).toBe('Item 2: n3')
      expect(cardC.getAttribute('class')).toContain('active')

      inputB.focus()
      inputB.typeInput('edited-b', 4)
      expect(cardB.querySelector('.note-out')!.textContent).toBe('edited-b')
      doc.querySelector('.upd')!.click()
      expect(doc.querySelector('[data-id="a"]')).toBe(cardA)
      expect(cardA.querySelector('.title')!.textContent).toBe('Alpha-2')
      expect(cardA.getAttribute('class')).toBe('card')
      expect(cardC.querySelector('.badge')!.textContent).toBe('Tag: new?')

      doc.querySelector('.rev')!.click()
      expect(doc.querySelectorAll('.card').map((n) => n.getAttribute('data-id'))).toEqual([
        'd',
        'c',
        'b',
        'a',
      ])
      expect(doc.querySelector('[data-id="b"]')).toBe(cardB)
      expect(doc.querySelector('[data-id="c"]')).toBe(cardC)
      expect(doc.activeElement).toBe(inputB)
      expect(inputB.selectionStart).toBe(4)
      cardC.querySelector('.pick-btn')!.click()
      expect(picked).toEqual(['1:c:Gamma'])
    }

    // Prerendered >= 4 element keyed list adopts SSR rows with 0 createElement calls
    const preApp = await mountCompiledSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const rows = ref([{ id: '1', title: 'One', tag: 'a' }, { id: '2', title: 'Two', tag: 'b' }])
function pushRow() { rows.value.push({ id: '3', title: 'Three', tag: 'c' }) }
function renameFirst() { rows.value[0]!.title = 'One-Updated' }
function swapRows() { rows.value.reverse() }
</script>
<template>
  <div>
    <ul><li v-for="r in rows" :key="r.id" class="pre-card" :data-id="r.id"><div class="box"><strong class="t">{{ r.title }}</strong><span class="g">{{ r.tag }}</span></div></li></ul>
    <button class="pb" @click="pushRow">+</button><button class="rb" @click="renameFirst">R</button><button class="sb" @click="swapRows">S</button>
  </div>
</template>
<style scoped>.pre-card { padding: 4px; } .t { font-weight: 700; }</style>`,
      '/src/PrerenderCards.vue',
    )
    expect(preApp.js).toContain("document.createElement('template')")
    expect(preApp.doc.createElementCalls).toBe(0)
    const [ssrRow0, ssrRow1] = preApp.doc.querySelectorAll('.pre-card')
    preApp.doc.querySelector('.rb')!.click()
    expect(ssrRow0!.querySelector('.t')!.textContent).toBe('One-Updated')
    expect(preApp.doc.createElementCalls).toBe(0)

    preApp.doc.querySelector('.pb')!.click()
    expect(preApp.doc.createElementCalls).toBe(1)
    const afterPush = preApp.doc.querySelectorAll('.pre-card')
    expect(afterPush[0]).toBe(ssrRow0)
    expect(afterPush[1]).toBe(ssrRow1)
    expect(afterPush[2]!.hasAttribute('data-v-prerender-cards')).toBe(true)
    expect(afterPush[2]!.querySelector('.t')!.textContent).toBe('Three')
    preApp.doc.querySelector('.sb')!.click()
    expect(preApp.doc.querySelector('[data-id="1"]')).toBe(ssrRow0)
  })

  it('uses <template> clone for complex unkeyed v-for (>= 4 elements) and skips it for simple rows or structural directives', async () => {
    const complexUnkeyed = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref([{ name: 'One', tag: 'x' }])
function push() { items.value.push({ name: 'Two', tag: 'y' }) }
</script>
<template>
  <div>
    <div class="list"><div v-for="(it, idx) in items" class="row"><span class="idx">#{{ idx }}</span><strong class="name">{{ it.name }}</strong><em class="tag">{{ it.tag }}</em></div></div>
    <button class="push" @click="push">+</button>
  </div>
</template>
<style scoped>.row { display: flex; } .name { font-weight: bold; }</style>`

    const { autoApp, signalApp } = await assertDualModeParity(complexUnkeyed, (doc) => {
      doc.querySelector('.push')!.click()
      const rows = doc.querySelectorAll('.row')
      expect(rows).toHaveLength(2)
      expect(rows[1]!.querySelector('.name')!.textContent).toBe('Two')
      expect(rows[1]!.querySelector('.tag')!.textContent).toBe('y')
    })
    for (const app of [autoApp, signalApp]) {
      expect(app.js).toContain("document.createElement('template')")
      expect(app.js).toContain('.content.firstElementChild.cloneNode(true)')
      const scopeAttr = /data-v-[a-z0-9-]+/.exec(app.html)![0]!
      expect(app.doc.querySelectorAll('.row')[1]!.hasAttribute(scopeAttr)).toBe(true)
    }

    for (const keyAttr of [':key="x"', '']) {
      const simple = await compileSfc(
        `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref(['a', 'b'])
function add() { items.value.push('c') }
</script>
<template><ul><li v-for="x in items" ${keyAttr}>{{ x }}</li></ul><button @click="add">+</button></template>`,
        '/src/SimpleRow.vue',
        { format: false },
      )
      expect(simple.js).not.toContain("createElement('template')")
      expect(simple.js).not.toContain('cloneNode(true)')
    }

    const structuralCases = [
      `<article v-for="x in items" :key="x"><div><span v-if="x === 'a'">A</span><b>{{ x }}</b><i>ok</i></div></article>`,
      `<article v-for="x in items" :key="x"><div><span v-html="x"></span><b>1</b><i>2</i></div></article>`,
      `<article v-for="x in items" :key="x"><div v-bind="extra"><span>{{ x }}</span><b>1</b><i>2</i></div></article>`,
    ]
    for (const tpl of structuralCases) {
      const compiled = await compileSfc(
        `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref(['a', 'b'])
const extra = ref({ 'data-x': '1' })
function add() { items.value.push('c') }
</script><template><div>${tpl}<button @click="add">+</button></div></template>`,
        '/src/StructuralBailout.vue',
        { format: false },
      )
      expect(compiled.js).not.toContain('cloneNode(true)')
    }
  })
})
