import { describe, expect, it, vi } from 'vitest'
import { compilePage, VueStaticCompileError } from '../../../src/index.js'
import { compileSfcBrowser } from '../../../src/browser.js'
import {
  effect,
  isRef,
  nextTick,
  shallowRef,
  unref,
  watch,
} from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'

describe('shallowRef runtime and compiler integration', () => {
  it('skips deep Proxy wrapping and notifies only on .value replacement', async () => {
    const raw = { count: 1, nested: { label: 'a' } }
    const s = shallowRef(raw)

    expect(isRef(s)).toBe(true)
    expect(unref(s)).toBe(raw)
    expect(s.value).toBe(raw)

    const effSpy = vi.fn()
    const watchShallow = vi.fn()
    const watchDeep = vi.fn()

    const stopEff = effect(() => {
      effSpy(s.value.count)
    })
    const stopShallow = watch(s, watchShallow)
    const stopDeep = watch(s, watchDeep, { deep: true })

    expect(effSpy).toHaveBeenCalledTimes(1)

    // In-place mutation must NOT trigger shallowRef subscribers
    s.value.count = 2
    s.value.nested.label = 'b'
    await nextTick()
    expect(effSpy).toHaveBeenCalledTimes(1)
    expect(watchShallow).not.toHaveBeenCalled()
    expect(watchDeep).not.toHaveBeenCalled()

    // Equal reference assignment is skipped
    s.value = raw
    await nextTick()
    expect(effSpy).toHaveBeenCalledTimes(1)

    // Whole .value replacement triggers all subscribers
    const nextRaw = { count: 3, nested: { label: 'c' } }
    s.value = nextRaw
    expect(s.value).toBe(nextRaw)
    expect(effSpy).toHaveBeenCalledTimes(2)
    expect(effSpy).toHaveBeenLastCalledWith(3)

    await nextTick()
    expect(watchShallow).toHaveBeenCalledTimes(1)
    expect(watchShallow).toHaveBeenCalledWith(nextRaw, raw, expect.any(Function))
    expect(watchDeep).toHaveBeenCalledTimes(1)

    stopEff()
    stopShallow()
    stopDeep()
  })

  it('compiles shallowRef in SFCs across Node and Browser entries and rejects multi-declarators', async () => {
    const source = `<script setup lang="ts">
import { shallowRef } from 'vite-plugin-vue-static'

interface Item {
  id: number
  title: string
}

const items = shallowRef<Item[]>([{ id: 1, title: 'Alpha' }])

function replaceList() {
  items.value = [
    { id: 2, title: 'Beta' },
    { id: 3, title: 'Gamma' },
  ]
}
</script>
<template>
  <button type="button" @click="replaceList">Load</button>
  <ul>
    <li v-for="item in items" :key="item.id">{{ item.title }}</li>
  </ul>
</template>`

    const resolver = createMemoryResolver({ '/src/pages/index.vue': source })
    const pageRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    expect(pageRes.html).toContain('<li>Alpha</li>')
    expect(pageRes.npmImports).toContain('@vue-static-template/core/reactivity')
    const pageJs = pageRes.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain('shallowRef')

    const browserRes = await compileSfcBrowser(source, '/src/pages/index.vue', { format: false })
    expect(browserRes.html).toContain('<li>Alpha</li>')
    expect(browserRes.js).toContain('shallowRef')

    // Multi-declarator validation rejects combining shallowRef with another declarator
    let caught: unknown
    try {
      await compileSfcBrowser(
        `<script setup lang="ts">
import { shallowRef } from 'vite-plugin-vue-static'
const a = shallowRef(1), b = shallowRef(2)
</script>
<template><p>{{ a }} {{ b }}</p></template>`,
        '/src/Bad.vue',
      )
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect((caught as VueStaticCompileError).diagnostic.code).toBe('NO_MULTI_DECLARATOR_MACRO')
  })

  it('keeps shallowRef out of __traverse when forwarding props despite in-place writes and helper calls', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Viewer.vue': `<script setup lang="ts">
const { rows } = defineProps<{ rows: { items: string[]; cached?: boolean } }>()
</script>
<template><p>{{ rows.items.length }}</p></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { shallowRef } from '@vue-static-template/core'
import Viewer from '../components/Viewer.vue'
const rows = shallowRef<{ items: string[]; cached?: boolean }>({ items: ['a'] })
function fill(target: typeof rows) {
  target.value = { items: [...target.value.items, 'b'] }
}
function touch() {
  rows.value.cached = true
  fill(rows)
}
</script>
<template>
  <button @click="touch">Touch</button>
  <Viewer :rows="rows" />
</template>`,
    })

    const pageRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const pageJs = pageRes.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).not.toContain('__traverse')
    expect(pageJs).toContain('watch(')
  })
})
