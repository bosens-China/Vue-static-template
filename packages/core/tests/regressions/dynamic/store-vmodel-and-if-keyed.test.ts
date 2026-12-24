import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc, ref, VueStaticCompileError } from '../../../src/index.js'
import { compileSfcBrowser } from '../../../src/browser.js'
import * as domRuntime from '../../../src/runtime/dom/index.js'
import * as reactivityRuntime from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument } from '../../reliability/dom-harness.js'
import { mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

const texts = (doc: MiniDocument, sel: string): string[] =>
  doc.querySelectorAll(sel).map((el) => el.textContent)

function evalScriptStrict(
  doc: MiniDocument,
  code: string,
  exportsByPath: Map<string, Record<string, unknown>>,
): Record<string, unknown> {
  const imported: Record<string, unknown> = {}
  const stripped = code
    .replace(
      /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
      (_m, specs: string, spec: string) => {
        const normalized = spec.replace(/^(?:\.\.\/)+|^\.\//, '')
        const base = normalized.split('/').pop() ?? normalized
        const mod = spec.includes('@vue-static-template/core/reactivity')
          ? (reactivityRuntime as unknown as Record<string, unknown>)
          : spec.includes('@vue-static-template/core/dom')
            ? (domRuntime as unknown as Record<string, unknown>)
            : (exportsByPath.get(normalized) ?? exportsByPath.get(base) ?? {})
        for (const part of specs.split(',')) {
          const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
          const name = rawName!.trim()
          imported[(rawAlias ?? name).trim()] = mod[name]
        }
        return ''
      },
    )
    .replace(/export\s+function\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1 = function $1')
    .replace(/export\s+const\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1')

  const __exports: Record<string, unknown> = {}
  const fn = new Function(
    'document',
    'console',
    '__exports',
    ...Object.keys(imported),
    `"use strict";\n${stripped}`,
  )
  fn(doc, console, __exports, ...Object.values(imported))
  return __exports
}

function runCompiledPageStrict(
  page: Awaited<ReturnType<typeof compilePage>>,
  localModuleImpls: Record<string, Record<string, unknown>>,
): MiniDocument {
  const doc = new MiniDocument(page.html)
  const exportsByPath = new Map<string, Record<string, unknown>>(Object.entries(localModuleImpls))
  const register = (fileName: string, exp: Record<string, unknown>): void => {
    exportsByPath.set(fileName.replace(/^assets\/js\//, ''), exp)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, 'components/'), exp)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, ''), exp)
  }
  for (const s of page.scripts.filter((x) => x.fileName.startsWith('assets/js/components/'))) {
    register(s.fileName, evalScriptStrict(doc, s.code, exportsByPath))
  }
  const pageScript = page.scripts.find((x) => x.fileName.startsWith('assets/js/pages/'))
  if (pageScript)
    register(pageScript.fileName, evalScriptStrict(doc, pageScript.code, exportsByPath))
  return doc
}

describe('v-model on store.field.value, store.field, and nested plain .value', () => {
  it('reads and writes v-model="cart.transientNote.value" and v-model="cart.transientNote" without crashing in strict ESM', async () => {
    const transientNote = ref('')
    const coupon = ref('SAVE10')
    const state = ref({ form: { name: 'Ada' } })
    const box = { value: 'plain-init' }
    const useCartStore = () => ({ transientNote, coupon, state, box })

    const resolver = createMemoryResolver({
      '/src/stores/cart.ts': 'export function useCartStore() {}',
      '/src/pages/index.vue': `<script setup lang="ts">
import { useCartStore } from '../stores/cart'
const cart = useCartStore()
</script>
<template>
  <input class="in-val" v-model="cart.transientNote.value" />
  <input class="in-ref" v-model="cart.coupon" />
  <input class="in-plain-val" v-model="cart.box.value" />
  <input class="in-nested" v-model="cart.state.form.name" />
  <p class="out">{{ cart.transientNote.value }}|{{ cart.coupon }}|{{ cart.state.form.name }}</p>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(js).not.toContain('unref(unref(cart).transientNote)')

    const doc = runCompiledPageStrict(page, { 'cart.js': { useCartStore } })
    expect(doc.querySelector('.out')!.textContent).toBe('|SAVE10|Ada')

    const inVal = doc.querySelector('.in-val')!
    inVal.typeInput('Leave at door')
    expect(transientNote.value).toBe('Leave at door')

    doc.querySelector('.in-ref')!.typeInput('VIP20')
    expect(coupon.value).toBe('VIP20')

    doc.querySelector('.in-plain-val')!.typeInput('plain-next')
    expect(box.value).toBe('plain-next')

    doc.querySelector('.in-nested')!.typeInput('Grace')
    expect(state.value.form.name).toBe('Grace')

    expect(doc.querySelector('.out')!.textContent).toBe('Leave at door|VIP20|Grace')

    transientNote.value = 'Updated externally'
    expect(inVal.value).toBe('Updated externally')
  })

  it('supports nested plain object property literally named "value" on a local ref and on a composable plain object', async () => {
    const state = ref({ nested: { value: 'alpha' } })
    const box = { value: 'beta' }
    const plainObjStore = () => ({ state, box })
    const resolver = createMemoryResolver({
      '/src/stores/box.ts': 'export function useBoxStore() {}',
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useBoxStore } from '../stores/box'
const localObj = ref({ nested: { value: 'local-init' } })
const store = useBoxStore()
</script>
<template>
  <input class="a" v-model="localObj.nested.value" />
  <input class="b" v-model="store.state.nested.value" />
  <input class="c" v-model="store.box.value" />
  <p class="out">{{ localObj.nested.value }}|{{ store.state.nested.value }}|{{ store.box.value }}</p>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const doc = runCompiledPageStrict(page, { 'box.js': { useBoxStore: plainObjStore } })
    expect(doc.querySelector('.out')!.textContent).toBe('local-init|alpha|beta')

    doc.querySelector('.a')!.typeInput('local-next')
    doc.querySelector('.b')!.typeInput('alpha-next')
    doc.querySelector('.c')!.typeInput('beta-next')
    expect(state.value.nested.value).toBe('alpha-next')
    expect(box.value).toBe('beta-next')
    expect(doc.querySelector('.out')!.textContent).toBe('local-next|alpha-next|beta')
  })

  it('supports v-model="cart.transientNote.value" on child components and inside dynamic v-if', async () => {
    const transientNote = ref('start')
    const show = ref(true)
    const useCartStore = () => ({ transientNote, show })

    const resolver = createMemoryResolver({
      '/src/stores/cart.ts': 'export function useCartStore() {}',
      '/src/components/NoteBox.vue': `<script setup lang="ts">
const model = defineModel<string>({ default: '' })
</script>
<template><input class="child-in" v-model="model" /></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import NoteBox from '../components/NoteBox.vue'
import { useCartStore } from '../stores/cart'
const cart = useCartStore()
</script>
<template>
  <NoteBox v-model="cart.transientNote.value" />
  <div v-if="cart.show"><input class="if-in" v-model="cart.transientNote.value" /></div>
  <p class="out">{{ cart.transientNote.value }}</p>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const doc = runCompiledPageStrict(page, { 'cart.js': { useCartStore } })
    expect(doc.querySelector('.out')!.textContent).toBe('start')

    doc.querySelector('.child-in')!.typeInput('from-child')
    expect(transientNote.value).toBe('from-child')
    expect(doc.querySelector('.if-in')!.value).toBe('from-child')

    doc.querySelector('.if-in')!.typeInput('from-if')
    expect(transientNote.value).toBe('from-if')
    expect(doc.querySelector('.out')!.textContent).toBe('from-if')
  })
})

describe('reactive aliases from composable and ref bindings', () => {
  it('compiles and executes const note = cart.transientNote in mustache, :attr, and v-model', async () => {
    const transientNote = ref('hello')
    const nested = { label: ref('express') }
    const useCartStore = () => ({ transientNote, nested })

    const resolver = createMemoryResolver({
      '/src/stores/cart.ts': 'export function useCartStore() {}',
      '/src/pages/index.vue': `<script setup lang="ts">
import { useCartStore } from '../stores/cart'
const cart = useCartStore()
const note = cart.transientNote
const { transientNote: destructured } = cart
const sub = cart.nested
const label = sub.label
</script>
<template>
  <input class="in-note" v-model="note" />
  <input class="in-label" v-model="label" />
  <p class="out" :data-note="note" :data-label="label">{{ note }}|{{ destructured }}|{{ label }}</p>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const doc = runCompiledPageStrict(page, { 'cart.js': { useCartStore } })
    const out = doc.querySelector('.out')!
    expect(out.textContent).toBe('hello|hello|express')
    expect(out.getAttribute('data-note')).toBe('hello')
    expect(out.getAttribute('data-label')).toBe('express')

    doc.querySelector('.in-note')!.typeInput('updated')
    expect(transientNote.value).toBe('updated')
    expect(out.textContent).toBe('updated|updated|express')
    expect(out.getAttribute('data-note')).toBe('updated')

    doc.querySelector('.in-label')!.typeInput('overnight')
    expect(nested.label.value).toBe('overnight')
    expect(out.textContent).toBe('updated|updated|overnight')
    expect(out.getAttribute('data-label')).toBe('overnight')
  })

  it('preserves 0 B erasure for provably pure scalar ref/computed components while supporting derived runtime bindings', async () => {
    const sfc = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
const count = ref(2)
const doubled = computed(() => count.value * 2)
const initialSnapshot = count.value + 10
function inc() { count.value++ }
</script>
<template>
  <button class="inc" @click="inc">{{ count }}|{{ doubled }}|{{ initialSnapshot }}</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/Erased.vue', { format: false })
      expect(res.js).not.toContain('@vue-static-template/core/reactivity')
    }
    const { doc } = await mountCompiledSfc(sfc, '/src/Erased.vue')
    expect(doc.querySelector('.inc')!.textContent).toBe('2|4|12')
    doc.querySelector('.inc')!.click()
    expect(doc.querySelector('.inc')!.textContent).toBe('3|6|12')
  })

  it('still reports STATIC_EVAL_ERROR for non-reactive browser-global constants', async () => {
    const sfc = `<script setup lang="ts">
import { useCartStore } from '../stores/cart'
const cart = useCartStore()
const raw = localStorage.getItem('x')
</script>
<template><p>{{ cart.title }}{{ raw }}</p></template>`

    let caught: unknown
    try {
      await compilePage({
        entryFile: '/src/pages/index.vue',
        resolver: createMemoryResolver({
          '/src/stores/cart.ts': 'export function useCartStore() {}',
          '/src/pages/index.vue': sfc,
        }),
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect((caught as VueStaticCompileError).diagnostic.code).toBe('STATIC_EVAL_ERROR')
  })
})

describe('dynamic v-if keyed v-for dead-adopt elimination and shared factory', () => {
  it('omits dead __adopt and __hydrate code for initially inactive SSR branch and switches cleanly at runtime', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref<Array<{ id: number; name: string }>>([])
function fill() { items.value = [{ id: 1, name: 'apple' }, { id: 2, name: 'banana' }] }
function reverse() { items.value = [...items.value].reverse() }
function clear() { items.value = [] }
</script>
<template>
  <div>
    <button class="fill" @click="fill">fill</button>
    <button class="rev" @click="reverse">rev</button>
    <button class="clr" @click="clear">clr</button>
    <p v-if="items.length === 0" class="empty">Empty</p>
    <ul v-else class="list">
      <li v-for="item in items" :key="item.id" class="row">{{ item.name }}</li>
    </ul>
  </div>
</template>`

    const { doc, html, js } = await mountCompiledSfc(sfc, '/src/InactiveKeyedIf.vue')
    expect(html).toContain('Empty')
    expect(js).not.toContain('__hydrate___kState')
    expect(js.match(/const __create___kState\d+\s*=/g) ?? []).toHaveLength(1)

    expect(texts(doc, '.empty')).toEqual(['Empty'])
    doc.querySelector('.fill')!.click()
    const rowsBefore = doc.querySelectorAll('.row')
    expect(rowsBefore.map((el) => el.textContent)).toEqual(['apple', 'banana'])

    doc.querySelector('.rev')!.click()
    const rowsAfter = doc.querySelectorAll('.row')
    expect(rowsAfter.map((el) => el.textContent)).toEqual(['banana', 'apple'])
    expect(rowsAfter[0]).toBe(rowsBefore[1])
    expect(rowsAfter[1]).toBe(rowsBefore[0])

    doc.querySelector('.clr')!.click()
    expect(texts(doc, '.empty')).toEqual(['Empty'])
    expect(texts(doc, '.row')).toEqual([])
  })

  it('omits __adopt parameter entirely when SSR host is empty (unprobed composable branch)', async () => {
    const items = ref<Array<{ id: number; name: string }>>([])
    const useCartStore = () => ({ items })

    const resolver = createMemoryResolver({
      '/src/stores/cart.ts': 'export function useCartStore() {}',
      '/src/pages/index.vue': `<script setup lang="ts">
import { useCartStore } from '../stores/cart'
const cart = useCartStore()
</script>
<template><p v-if="cart.items.value.length === 0" class="empty">Empty</p><ul v-else><li v-for="item in cart.items.value" :key="item.id" class="row">{{ item.name }}</li></ul></template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(js).not.toContain('__adopt')
    expect(js).not.toContain('__hydrate___kState')
    expect(js.match(/const __create___kState\d+\s*=/g) ?? []).toHaveLength(1)

    const doc = runCompiledPageStrict(page, { 'cart.js': { useCartStore } })
    expect(texts(doc, '.empty')).toEqual(['Empty'])

    items.value = [
      { id: 1, name: 'x' },
      { id: 2, name: 'y' },
    ]
    const firstRows = doc.querySelectorAll('.row')
    expect(firstRows.map((el) => el.textContent)).toEqual(['x', 'y'])
    items.value = [items.value[1]!, items.value[0]!]
    const swapped = doc.querySelectorAll('.row')
    expect(swapped[0]).toBe(firstRows[1])
    expect(swapped[1]).toBe(firstRows[0])
    items.value = []
    expect(texts(doc, '.empty')).toEqual(['Empty'])
  })

  it('adopts SSR rows in place without duplicating __create___kState when keyed v-for branch is initially active', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const items = ref([{ id: 1, name: 'one' }, { id: 2, name: 'two' }])
function toggle() { show.value = !show.value }
function reverse() { items.value = [...items.value].reverse() }
</script>
<template><div><button class="tog" @click="toggle">tog</button><button class="rev" @click="reverse">rev</button><ul v-if="show" class="list"><li v-for="it in items" :key="it.id" class="row">{{ it.name }}</li></ul><p v-else class="off">Off</p></div></template>`

    const compiled = await compileSfc(sfc, '/src/ActiveKeyedIf.vue', { format: false })
    expect(compiled.js.match(/const __create___kState\d+\s*=/g) ?? []).toHaveLength(1)
    expect(compiled.js.match(/const __hydrate___kState\d+\s*=/g) ?? []).toHaveLength(1)
    expect(compiled.js.match(/__reconcileKeyed\(/g) ?? []).toHaveLength(1)

    const doc = new MiniDocument(compiled.html)
    const ssrLis = doc.querySelectorAll('.row')
    expect(ssrLis.map((el) => el.textContent)).toEqual(['one', 'two'])
    evalScriptStrict(doc, compiled.js, new Map())
    expect(doc.querySelectorAll('.row')).toEqual([ssrLis[0], ssrLis[1]])

    doc.querySelector('.rev')!.click()
    expect(doc.querySelectorAll('.row')).toEqual([ssrLis[1], ssrLis[0]])
    doc.querySelector('.tog')!.click()
    expect(texts(doc, '.off')).toEqual(['Off'])
    doc.querySelector('.tog')!.click()
    expect(texts(doc, '.row')).toEqual(['two', 'one'])
  })
})
