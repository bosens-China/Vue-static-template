import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'
import {
  ERASED_COUNTER_CARD,
  MODEL_BOX,
  SEARCH_PANEL,
  SEARCH_TRACKER_COMPOSABLE,
  SIGNAL_COUNTER_CARD,
  USER_CARD,
} from './fixtures.js'

describe('stateful child components inside dynamic v-if / v-for', () => {
  it('mounts, updates props, forwards emits, and cleanly disposes watch/watchEffect/onCleanup/_onScopeDispose across v-if false -> true -> false -> true', async () => {
    const logs: string[] = []
    const app = await mountCompiledPage(
      {
        '/src/composables/useSearchLifecycle.ts': SEARCH_TRACKER_COMPOSABLE,
        '/src/components/SearchPanel.vue': SEARCH_PANEL,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import SearchPanel from '../components/SearchPanel.vue'

const visible = ref(false)
const q = ref('vue')
const picked = ref('')
function toggle() { visible.value = !visible.value }
function setSvelte() { q.value = 'svelte' }
function setGhost() { q.value = 'ghost' }
function onSelect(val: string) { picked.value = val }
</script>
<template>
  <div>
    <button class="toggle" @click="toggle">Toggle</button>
    <button class="q-svelte" @click="setSvelte">Svelte</button>
    <button class="q-ghost" @click="setGhost">Ghost</button>
    <output class="picked">{{ picked }}</output>
    <SearchPanel v-if="visible" :query="q" @select="onSelect" />
  </div>
</template>`,
      },
      '/src/pages/index.vue',
      { __log: (msg: string) => logs.push(msg) },
    )

    expect(app.doc.querySelector('.search-panel')).toBeNull()
    expect(logs).toEqual([])
    expect(app.pageResult.styles.some((s) => s.code.includes('data-v-search-panel'))).toBe(true)

    app.doc.querySelector('.toggle')!.click()
    const panel1 = app.doc.querySelector('.search-panel')!
    expect(panel1).not.toBeNull()
    expect(panel1.hasAttribute('data-v-search-panel')).toBe(true)
    expect(app.doc.querySelector('.panel-query')!.textContent).toBe('vue')
    expect(logs).toEqual(['mount:panel', 'effect:vue#0'])

    app.doc.querySelector('.panel-bump')!.click()
    expect(app.doc.querySelector('.panel-summary')!.textContent).toBe('vue#1')
    app.doc.querySelector('.q-svelte')!.click()
    expect(app.doc.querySelector('.panel-query')!.textContent).toBe('svelte')
    expect(app.doc.querySelector('.panel-summary')!.textContent).toBe('svelte#1')
    expect(logs).toContain('watch:svelte')
    expect(logs).toContain('effect:svelte#1')

    app.doc.querySelector('.panel-pick')!.click()
    expect(app.doc.querySelector('.picked')!.textContent).toBe('svelte#1')

    logs.length = 0
    app.doc.querySelector('.toggle')!.click()
    expect(app.doc.querySelector('.search-panel')).toBeNull()
    expect(logs).toContain('watch-cleanup:svelte')
    expect(logs).toContain('effect-cleanup:svelte#1')
    expect(logs).toContain('dispose:panel')

    logs.length = 0
    app.doc.querySelector('.q-ghost')!.click()
    expect(logs).toEqual([])

    app.doc.querySelector('.toggle')!.click()
    expect(app.doc.querySelector('.panel-query')!.textContent).toBe('ghost')
    expect(app.doc.querySelector('.panel-bump')!.textContent).toBe('0')
    expect(logs).toEqual(['mount:panel', 'effect:ghost#0'])
  })

  it('adopts SSR-prerendered stateful child on initial truthy v-if and disposes across v-else-if / v-else switches', async () => {
    const logs: string[] = []
    const app = await mountCompiledPage(
      {
        '/src/composables/useSearchLifecycle.ts': SEARCH_TRACKER_COMPOSABLE,
        '/src/components/SearchPanel.vue': SEARCH_PANEL,
        '/src/components/ErasedCard.vue': ERASED_COUNTER_CARD,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import SearchPanel from '../components/SearchPanel.vue'
import ErasedCard from '../components/ErasedCard.vue'

const mode = ref('search')
const q = ref('initial')
function toCard() { mode.value = 'card' }
function toEmpty() { mode.value = 'empty' }
</script>
<template>
  <div>
    <button class="to-card" @click="toCard">Card</button>
    <button class="to-empty" @click="toEmpty">Empty</button>
    <SearchPanel v-if="mode === 'search'" :query="q" />
    <ErasedCard v-else-if="mode === 'card'" :label="q" />
    <p v-else class="empty-msg">None</p>
  </div>
</template>`,
      },
      '/src/pages/index.vue',
      { __log: (msg: string) => logs.push(msg) },
    )

    expect(app.html).toContain('data-v-search-panel')
    expect(app.html).toContain('initial')
    expect(app.doc.createElementCalls).toBe(0)
    expect(logs).toEqual(['mount:panel', 'effect:initial#0'])

    logs.length = 0
    app.doc.querySelector('.to-card')!.click()
    expect(app.doc.querySelector('.search-panel')).toBeNull()
    expect(logs).toContain('dispose:panel')
    expect(app.doc.querySelector('.tier-badge')!.textContent).toBe('initial:0')

    app.doc.querySelector('.to-empty')!.click()
    expect(app.doc.querySelector('.tier-card')).toBeNull()
    expect(app.doc.querySelector('.empty-msg')!.textContent).toBe('None')
  })

  it('reuses keyed v-for stateful child instances across reorder/prop updates, preserves local state & focus, and stops watchers on delete', async () => {
    const logs: string[] = []
    const app = await mountCompiledPage(
      {
        '/src/components/UserCard.vue': USER_CARD,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import UserCard from '../components/UserCard.vue'

const users = ref([
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
])
function reverseOrder() { users.value = [...users.value].reverse() }
function renameAlice() {
  users.value = users.value.map((u) => (u.id === 1 ? { ...u, name: 'Alice Prime' } : u))
}
function addCarol() { users.value = [...users.value, { id: 3, name: 'Carol' }] }
function remove(id: number) { users.value = users.value.filter((u) => u.id !== id) }
</script>
<template>
  <div>
    <button class="reverse" @click="reverseOrder">Reverse</button>
    <button class="rename" @click="renameAlice">Rename</button>
    <button class="add" @click="addCarol">Add</button>
    <div class="list">
      <UserCard v-for="user in users" :key="user.id" :user="user" @remove="remove" />
    </div>
  </div>
</template>`,
      },
      '/src/pages/index.vue',
      { __log: (msg: string) => logs.push(msg) },
    )

    expect(app.html).toContain('Alice')
    expect(app.html).toContain('Bob')
    expect(app.doc.createElementCalls).toBe(0)

    const initialCards = app.doc.querySelectorAll('.user-card')
    expect(initialCards).toHaveLength(2)
    const aliceCard = initialCards[0]!
    const bobCard = initialCards[1]!
    expect(aliceCard.hasAttribute('data-v-user-card')).toBe(true)

    aliceCard.querySelector('.card-like')!.click()
    aliceCard.querySelector('.card-like')!.click()
    expect(aliceCard.querySelector('.card-like')!.textContent).toBe('2')

    const bobInput = bobCard.querySelector('.card-note')!
    bobInput.focus()
    bobInput.typeInput('hello')
    expect(app.doc.activeElement).toBe(bobInput)

    app.doc.querySelector('.reverse')!.click()
    const reordered = app.doc.querySelectorAll('.user-card')
    expect(reordered[0]).toBe(bobCard)
    expect(reordered[1]).toBe(aliceCard)
    expect(aliceCard.querySelector('.card-like')!.textContent).toBe('2')
    expect(app.doc.activeElement).toBe(bobInput)
    expect(bobInput.value).toBe('hello')

    logs.length = 0
    app.doc.querySelector('.rename')!.click()
    expect(aliceCard.querySelector('.card-name')!.textContent).toBe('Alice Prime')
    expect(aliceCard.querySelector('.card-like')!.textContent).toBe('2')
    expect(logs).toEqual(['card-cleanup:1:Alice', 'card-watch:1:Alice Prime'])

    logs.length = 0
    app.doc.querySelector('.add')!.click()
    const afterAdd = app.doc.querySelectorAll('.user-card')
    expect(afterAdd).toHaveLength(3)
    expect(afterAdd[2]!.hasAttribute('data-v-user-card')).toBe(true)
    expect(afterAdd[2]!.querySelector('.card-name')!.textContent).toBe('Carol')
    expect(logs).toEqual(['card-watch:3:Carol'])

    logs.length = 0
    aliceCard.querySelector('.card-remove')!.click()
    expect(
      app.doc.querySelectorAll('.user-card').map((n) => n.querySelector('.card-name')!.textContent),
    ).toEqual(['Bob', 'Carol'])
    expect(logs).toEqual(['card-cleanup:1:Alice Prime'])
  })

  it('supports identical behavior across 0 B erased-tier and signal-runtime stateful children with scoped CSS, defineModel, and unkeyed v-for cleanup', async () => {
    const runTier = async (cardSource: string, cardName: string) => {
      const app = await mountCompiledPage({
        [`/src/components/${cardName}.vue`]: cardSource,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import TierCard from '../components/${cardName}.vue'

const show = ref(false)
const label = ref('A')
const lastPing = ref('')
function toggle() { show.value = !show.value }
function nextLabel() { label.value = 'B' }
function onPing(v: string) { lastPing.value = v }
</script>
<template>
  <div>
    <button class="toggle" @click="toggle">Toggle</button>
    <button class="next" @click="nextLabel">Next</button>
    <span class="ping-out">{{ lastPing }}</span>
    <TierCard v-if="show" :label="label" @ping="onPing" />
  </div>
</template>`,
      })

      app.doc.querySelector('.toggle')!.click()
      const card = app.doc.querySelector('.tier-card')!
      const kebab = cardName.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
      expect(card.hasAttribute(`data-v-${kebab}`)).toBe(true)
      expect(app.doc.querySelector('.tier-badge')!.textContent).toBe('A:0')
      app.doc.querySelector('.tier-inc')!.click()
      expect(app.doc.querySelector('.tier-badge')!.textContent).toBe('A:1')
      app.doc.querySelector('.next')!.click()
      expect(app.doc.querySelector('.tier-badge')!.textContent).toBe('B:1')
      app.doc.querySelector('.tier-ping')!.click()
      expect(app.doc.querySelector('.ping-out')!.textContent).toBe('B:1')
      app.doc.querySelector('.toggle')!.click()
      expect(app.doc.querySelector('.tier-card')).toBeNull()
      return app
    }

    const erasedApp = await runTier(ERASED_COUNTER_CARD, 'ErasedCard')
    const signalApp = await runTier(SIGNAL_COUNTER_CARD, 'SignalCard')

    const erasedScript = erasedApp.pageResult.scripts.find((s) =>
      s.fileName.includes('erased-card'),
    )!
    expect(erasedScript.code).not.toContain('@vue-static-template/core/reactivity')
    const signalScript = signalApp.pageResult.scripts.find((s) =>
      s.fileName.includes('signal-card'),
    )!
    expect(signalScript.code).toContain('@vue-static-template/core/reactivity')

    const logs: string[] = []
    const modelApp = await mountCompiledPage(
      {
        '/src/components/ModelBox.vue': MODEL_BOX,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ModelBox from '../components/ModelBox.vue'

const show = ref(true)
const items = ref(['x', 'y'])
const msg = ref('hi')
function clearItems() { items.value = [] }
</script>
<template>
  <div>
    <button class="clear" @click="clearItems">Clear</button>
    <p class="parent-msg">{{ msg }}</p>
    <ModelBox v-if="show" v-model="msg" />
    <div class="unkeyed"><ModelBox v-for="item in items" :model-value="item" /></div>
  </div>
</template>`,
      },
      '/src/pages/index.vue',
      { __log: (m: string) => logs.push(m) },
    )

    modelApp.doc.querySelector('.mbang')!.click()
    expect(modelApp.doc.querySelector('.parent-msg')!.textContent).toBe('hi!')
    logs.length = 0
    modelApp.doc.querySelector('.clear')!.click()
    expect(modelApp.doc.querySelectorAll('.unkeyed .mbox')).toHaveLength(0)
    expect(logs).toEqual(['model-clean:x', 'model-clean:y'])
  })

  it('rejects <component :is> and unsupported dynamic block component cases cleanly at compile time', async () => {
    const dynCompResolver = createMemoryResolver({
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const comp = 'div'
</script>
<template><component :is="comp" v-if="show" /></template>`,
    })
    await expect(
      compilePage({ entryFile: '/src/pages/index.vue', resolver: dynCompResolver }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(VueStaticCompileError)
      expect((err as VueStaticCompileError).diagnostic.code).toBe('NO_DYNAMIC_COMPONENT')
      return true
    })

    const asyncResolver = createMemoryResolver({
      '/src/components/Panel.vue': SEARCH_PANEL,
      '/src/composables/useSearchLifecycle.ts': SEARCH_TRACKER_COMPOSABLE,
      '/src/pages/index.vue': `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible, ref } from 'vite-plugin-vue-static'
const LazyPanel = defineAsyncComponent({
  loader: () => import('../components/Panel.vue'),
  hydrate: hydrateOnVisible(),
})
const open = ref(true)
</script>
<template><LazyPanel v-if="open" query="hi" /></template>`,
    })
    await expect(
      compilePage({ entryFile: '/src/pages/index.vue', resolver: asyncResolver }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(VueStaticCompileError)
      expect((err as VueStaticCompileError).diagnostic.code).toBe('NO_COMPONENT_IN_DYNAMIC_BLOCK')
      return true
    })
  })
})
