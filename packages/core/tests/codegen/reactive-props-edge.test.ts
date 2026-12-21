import { describe, expect, it } from 'vitest'
import { compilePage, createCompilePageCache } from '../../src/index.js'
import { compilePage as compilePageBrowser } from '../../src/browser.js'
import * as reactivity from '../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../helpers.js'

function getScript(res: Awaited<ReturnType<typeof compilePage>>, fileName: string): string {
  return res.scripts.find((s) => s.fileName === fileName)?.code ?? ''
}

describe('Parent -> Child reactive props edge cases (TDZ, defaults, multi-ref, cache)', () => {
  it('avoids TDZ & ReferenceError when reactive prop defaults reference static imports or other props', async () => {
    const resolver = createMemoryResolver({
      '/src/data/limits.json': JSON.stringify({ defaultMax: 100 }),
      '/src/components/ErasedDefault.vue': `<script setup lang="ts">
const { base = 10, limit = base * 2 } = defineProps<{ base?: number; limit?: number }>()
</script><template><span>{{ limit }}</span></template>`,
      '/src/components/SignalDefault.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
import limits from '../data/limits.json'
const {
  base = limits.defaultMax,
  limit = base * 2,
} = defineProps<{ base?: number; limit?: number }>()
const seen: number[] = []
watch(() => limit, (v) => { seen.push(v) })
</script><template><span>{{ limit }}</span></template>`,
      '/src/pages/static-base.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ErasedDefault from '../components/ErasedDefault.vue'
import SignalDefault from '../components/SignalDefault.vue'
const lim = ref<number | undefined>(undefined)
</script>
<template>
  <div>
    <ErasedDefault :base="15" :limit="lim" />
    <SignalDefault :base="25" :limit="lim" />
  </div>
</template>`,
      '/src/pages/reactive-base.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import SignalDefault from '../components/SignalDefault.vue'
const base = ref<number | undefined>(undefined)
const lim = ref<number | undefined>(undefined)
</script><template><SignalDefault :base="base" :limit="lim" /></template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const staticBase = await runCompile({
        entryFile: '/src/pages/static-base.vue',
        resolver,
        format: false,
      })
      const erasedJs = getScript(staticBase, 'assets/js/components/erased-default.js')
      const sigJs = getScript(staticBase, 'assets/js/components/signal-default.js')
      const pageJs = getScript(staticBase, 'assets/js/pages/index.js')
      expect(erasedJs).toContain('base = 10')
      expect(pageJs).toContain('base: 15')
      expect(pageJs).toContain('base: 25')
      // Non-prop static import emitted BEFORE static prop destructuring BEFORE reactive prop ref
      expect(sigJs.indexOf('const limits =')).toBeLessThan(sigJs.indexOf('const { base ='))
      expect(sigJs.indexOf('const { base =')).toBeLessThan(sigJs.indexOf('const __prop_limit ='))

      const reactiveBase = await runCompile({
        entryFile: '/src/pages/reactive-base.vue',
        resolver,
        format: false,
      })
      const rbSigJs = getScript(reactiveBase, 'assets/js/components/signal-default.js')
      expect(rbSigJs).toContain('__prop_base.value * 2')
      expect(rbSigJs.indexOf('const limits =')).toBeLessThan(rbSigJs.indexOf('const __prop_base ='))
      expect(rbSigJs.indexOf('const __prop_base =')).toBeLessThan(
        rbSigJs.indexOf('const __prop_limit ='),
      )

      // Actually invoke generated SignalDefault initializer to verify zero runtime TDZ/ReferenceError
      const execBody = rbSigJs
        .replace(/^\s*import\s+.*$/gm, '')
        .replace(/export\s+function\s+initSignalDefault/, 'return function initSignalDefault')
      const initFn = new Function('ref', 'watch', 'effect', 'unref', execBody)(
        reactivity.ref,
        reactivity.watch,
        reactivity.effect,
        reactivity.unref,
      ) as (
        root: { textContent: string },
        props?: { base?: number; limit?: number },
      ) => { update: (next: { base?: number; limit?: number }) => void }
      const fakeRoot = { textContent: '' }
      const handle = initFn(fakeRoot, { base: undefined, limit: undefined })
      expect(fakeRoot.textContent).toBe('200')
      handle.update({ base: 30 })
      handle.update({ limit: undefined })
      expect(fakeRoot.textContent).toBe('60')
    }
  })

  it('tracks multi-ref + computed dynamic props and keeps CompilePageCache immutable across reactive then static compiles', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ActionBtn.vue': `<script setup lang="ts">
const { disabled = false } = defineProps<{ disabled?: boolean }>()
</script><template><button type="button" :disabled="disabled">Go</button></template>`,
      '/src/pages/dynamic.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import ActionBtn from '../components/ActionBtn.vue'
const loading = ref(false)
const name = ref('')
const isValid = computed(() => name.value.length > 0)
function start() {
  loading.value = true
}
function fill() {
  name.value = 'ok'
}
</script>
<template>
  <div>
    <button @click="start">Load</button>
    <button @click="fill">Fill</button>
    <ActionBtn :disabled="loading || !isValid" />
  </div>
</template>`,
      '/src/pages/static.vue': `<script setup lang="ts">
import ActionBtn from '../components/ActionBtn.vue'
</script><template><ActionBtn :disabled="false" /></template>`,
    })

    const compileCache = createCompilePageCache()
    const dynRes = await compilePage({
      entryFile: '/src/pages/dynamic.vue',
      resolver,
      compileCache,
      format: false,
    })
    const dynPageJs = getScript(dynRes, 'assets/js/pages/index.js')
    expect(dynRes.html).toContain('disabled')
    expect(dynPageJs).toContain('function updateLoading()')
    expect(dynPageJs).toContain('function updateName()')
    expect(
      dynPageJs.match(/__child1\?\.update\(\{ disabled: loading \|\| !getIsValid\(\) \}\)/g)
        ?.length,
    ).toBe(2)

    // Subsequent static compilation reusing the same CompilePageCache must stay 0 B static!
    const staticRes = await compilePage({
      entryFile: '/src/pages/static.vue',
      resolver,
      compileCache,
      format: false,
    })
    expect(staticRes.scripts).toEqual([])
    expect(staticRes.html).not.toContain('data-c=')
    expect(staticRes.html).not.toContain('disabled')
  })

  it('combines imported Props/Emits types, static v-for <slot :name>, and parent-to-child reactive v-model + watch (Node & Browser)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/types.ts': `export interface TabItem {
  key: string
  label: string
}
export interface TabPanelProps {
  tabs: TabItem[]
  activeKey?: string
}
export interface TabPanelEmits {
  'update:activeKey': [key: string]
}`,
      '/src/components/TabPanel.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
import type { TabPanelEmits, TabPanelProps } from './types'

const { tabs, activeKey = 'info' } = defineProps<TabPanelProps>()
const emit = defineEmits<TabPanelEmits>()
const seen: string[] = []
watch(
  () => activeKey,
  (next) => {
    seen.push(next)
  },
)
function select(key: string) {
  emit('update:activeKey', key)
}
</script>
<template>
  <div class="tabs">
    <button
      v-for="tab in tabs"
      type="button"
      :data-tab="tab.key"
      @click="select(tab.key)"
    >{{ tab.label }}</button>
    <section
      v-for="tab in tabs"
      v-show="activeKey === tab.key"
      :data-panel="tab.key"
    >
      <slot :name="tab.key" :tab="tab"><span>Fallback {{ tab.label }}</span></slot>
    </section>
  </div>
</template>`,
      '/src/pages/tdz.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Badge from '../components/Badge.vue'
const count = ref(0)
count.value = 1
</script>
<template><Badge :count="count" user-name="Alice" /></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import TabPanel from '../components/TabPanel.vue'
import type { TabItem } from '../components/types'

const tabs: TabItem[] = [
  { key: 'info', label: 'Info' },
  { key: 'specs', label: 'Specs' },
  { key: 'extra', label: 'Extra' },
]
const current = ref('info')
</script>
<template>
  <main>
    <TabPanel :tabs="tabs" v-model:activeKey="current">
      <template #info="{ tab }"><p>Info for {{ tab.label }}</p></template>
      <template #specs><p>Detailed Specs</p></template>
    </TabPanel>
    <output>{{ current }}</output>
  </main>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const compileCache = createCompilePageCache()
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        compileCache,
        format: false,
      })

      // 1. Imported types.ts tracked in usedFiles (both cache-miss and cache-hit)
      expect(res.usedFiles).toContain('/src/components/types.ts')
      const cachedRes = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        compileCache,
        format: false,
      })
      expect(cachedRes.usedFiles).toContain('/src/components/types.ts')

      // 2. Static v-for + <slot :name="tab.key"> expanded with scoped props & fallback
      expect(res.html).toContain('<p>Info for Info</p>')
      expect(res.html).toContain('<p>Detailed Specs</p>')
      expect(res.html).toContain('<span>Fallback Extra</span>')

      // 3. Parent->child reactive v-model sync + Signal Child watch + emit callback
      const pageJs = getScript(res, 'assets/js/pages/index.js')
      const childJs = getScript(res, 'assets/js/components/tab-panel.js')
      expect(pageJs).toContain('onUpdateActiveKey: (__v) => { current = __v; updateCurrent() }')
      expect(pageJs).toContain('__child1?.update({ activeKey: current })')
      expect(childJs).toContain('const __prop_activeKey = ref(')
      expect(childJs).toContain('watch(')
      expect(childJs).toContain('onUpdateActiveKey?.(key)')
      expect(childJs).toContain('return {')
      expect(childJs).toContain('update(')
    }
  })

  it('fixes pre-commit edge cases: top-level ref mutation TDZ, kebab props, nested v-model, and signal callback forwarding', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Badge.vue': `<script setup lang="ts">
const { count = 0, 'user-name': userName = 'anon' } = defineProps<{
  count?: number
  'user-name'?: string
}>()
</script>
<template><span class="badge">{{ userName }}:{{ count }}</span></template>`,
      '/src/components/SubPicker.vue': `<script setup lang="ts">
const emit = defineEmits<{ select: [id: string] }>()
function pick() {
  emit('select', 'ok')
}
</script>
<template><button @click="pick">Pick</button></template>`,
      '/src/components/WrapPicker.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
import SubPicker from './SubPicker.vue'
const { onPick } = defineProps<{ onPick?: (id: string) => void }>()
watch(() => onPick, () => {})
</script>
<template><SubPicker @select="onPick" /></template>`,
      '/src/components/NestedBox.vue': `<script setup lang="ts">
const { open = false } = defineProps<{ open?: boolean }>()
const emit = defineEmits<{ 'update:open': [v: boolean] }>()
function toggle() {
  emit('update:open', !open)
}
</script>
<template><button @click="toggle">{{ open }}</button></template>`,
      '/src/pages/tdz.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Badge from '../components/Badge.vue'
const count = ref(0)
count.value = 1
</script>
<template><Badge :count="count" user-name="Alice" /></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Badge from '../components/Badge.vue'
import WrapPicker from '../components/WrapPicker.vue'
import NestedBox from '../components/NestedBox.vue'

const count = ref(0)
count.value = 1
const form = ref({ nested: { open: false } })
const picked = ref('')
const handler = ref((id: string) => {
  picked.value = id
})
</script>
<template>
  <main>
    <Badge :count="count" user-name="Alice" />
    <NestedBox v-model:open="form.nested.open" />
    <WrapPicker :onPick="handler" />
    <output>{{ form.nested.open }}|{{ picked }}</output>
  </main>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        format: false,
      })

      // 1. Kebab-case prop resolves static initial value ('Alice', not 'anon')
      expect(res.html).toContain('Alice:<span data-bind="badge-t-1">0</span>')

      const tdzRes = await runCompile({
        entryFile: '/src/pages/tdz.vue',
        resolver,
        format: false,
      })
      const tdzPageJs = getScript(tdzRes, 'assets/js/pages/index.js')
      // 2. let __child1 declared BEFORE top-level `count = 1; updateCount()` in 0 B erased mode (zero TDZ)
      const declIdx = tdzPageJs.indexOf('let __child1')
      const assignIdx = tdzPageJs.indexOf('count = 1')
      expect(declIdx).toBeGreaterThan(-1)
      expect(assignIdx).toBeGreaterThan(declIdx)

      const pageJs = getScript(res, 'assets/js/pages/index.js')
      // 3. Non-primitive refs (`form`, `handler`) auto-select signal mode with deep-proxy nested v-model write
      expect(pageJs).toContain('onUpdateOpen: (__v) => { unref(form).nested.open = __v }')

      // 4. Signal child forwarding reactive callback prop wraps with (...__args) instead of $event
      const wrapJs = getScript(res, 'assets/js/components/wrap-picker.js')
      expect(wrapJs).toContain('onSelect: (...__args) => __prop_onPick.value?.(...__args)')
      expect(wrapJs).not.toContain('$event')
    }
  })
})
