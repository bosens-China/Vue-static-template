import { describe, expect, it } from 'vitest'
import { compilePageBrowser } from '../../../src/browser.js'
import { compilePage, type StaticDataResolver, VueStaticCompileError } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'

function createComposableResolver(
  files: Record<string, string>,
  modules: Record<string, Record<string, unknown>>,
): StaticDataResolver {
  const base = createMemoryResolver(files)
  return {
    resolveImport: base.resolveImport,
    readFile: base.readFile,
    async loadStaticData(filePath) {
      if (filePath in modules) return modules[filePath]!
      return base.loadStaticData(filePath)
    },
  }
}

describe('pure-state useXxx conservative build-time initial-value probing', () => {
  it('renders real initial static HTML for pure-state useCounter(10) while keeping browser script intact', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/useCounter.ts': `import { ref, computed } from '@vue-static-template/core/reactivity'
export const useCounter = (initial = 0) => {
      const count = ref(initial)
      const doubled = computed(() => count.value * 2)
      const inc = () => {
        count.value++
      }
      return { count, doubled, inc }
    }`,
      '/src/composables/useDirectCounter.ts': `import { ref, computed } from '@vue-static-template/core/reactivity'
export const useDirectCounter = (initial = 0) => ref(initial)`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { useCounter } from '../composables/useCounter'
import { useDirectCounter } from '../composables/useDirectCounter'

const counter = useCounter(10)
const direct = useDirectCounter(42)
</script>
<template>
  <main>
    <p class="count">{{ counter.count }}</p>
    <p class="doubled">{{ counter.doubled }}</p>
    <p class="direct">{{ direct }}</p>
    <button type="button" @click="counter.inc">+</button>
  </main>
</template>`,
    })

    for (const run of [compilePage, compilePageBrowser]) {
      const page = await run({ entryFile: '/src/pages/index.vue', resolver, format: false })
      expect(page.html).toMatch(/<p class="count"[^>]*>10<\/p>/)
      expect(page.html).toMatch(/<p class="doubled"[^>]*>20<\/p>/)
      expect(page.html).toMatch(/<p class="direct"[^>]*>42<\/p>/)

      const js = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(js).toContain('const counter = useCounter(10)')
      expect(js).toContain('const direct = useDirectCounter(42)')
      expect(js).toContain('effect(() =>')
    }
  })

  it('probes destructured useTabs("overview"), tuple useToggle(true), dependent computed, v-if, and v-show', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/useTabs.ts': `import { ref, computed } from '@vue-static-template/core/reactivity'
export const useTabs = (initial: string) => {
      const tab = ref(initial)
      const select = (next: string) => {
        tab.value = next
      }
      return { tab, select }
    }`,
      '/src/composables/useToggle.ts': `import { ref, computed } from '@vue-static-template/core/reactivity'
export const useToggle = (initial: boolean) => {
      const open = ref(initial)
      const toggle = () => {
        open.value = !open.value
      }
      return [open, toggle] as const
    }`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useTabs } from '../composables/useTabs'
import { useToggle } from '../composables/useToggle'

const { tab, select } = useTabs('overview')
const [isOpen, toggle] = useToggle(true)
const heading = computed(() => \`Active: \${tab.value.toUpperCase()}\`)
</script>
<template>
  <section>
    <p class="tab">{{ tab }}</p>
    <h2 class="heading">{{ heading }}</h2>
    <p class="open">{{ isOpen }}</p>
    <div v-if="tab === 'overview'" class="panel">Overview Content</div>
    <div v-else class="panel">Other Content</div>
    <p v-show="tab === 'settings'" class="settings">Settings</p>
    <button type="button" @click="select('settings')">Settings</button>
    <button type="button" @click="toggle">Toggle</button>
  </section>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(page.html).toMatch(/<p class="tab"[^>]*>overview<\/p>/)
    expect(page.html).toMatch(/<h2 class="heading"[^>]*>Active: OVERVIEW<\/h2>/)
    expect(page.html).toMatch(/<p class="open"[^>]*>true<\/p>/)
    expect(page.html).toContain('<div class="panel">Overview Content</div>')
    expect(page.html).not.toContain('Other Content')
    expect(page.html).toMatch(/<p[^>]*class="settings"[^>]*style="display: none"/)

    const js = page.scripts[0]?.code ?? ''
    expect(js).toMatch(/const \{ tab, select \} = useTabs\(['"]overview['"]\)/)
    expect(js).toContain('const [isOpen, toggle] = useToggle(true)')
  })

  it('silently falls back without failing build for browser-touching composables and thrown errors', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/browser.ts': `import {ref} from '@vue-static-template/core/reactivity'
export const useWindowWidth = () => ({ width: ref(window.innerWidth) })
const readFromBrowser = (key: string) => globalThis.localStorage.getItem(key)
export const useLocalStorage = (key: string) => ({val: ref(readFromBrowser(key))})
export function useTimer() { setInterval(() => {}, 1000); return { ticks: ref(0) } }
export function useBroken() { throw new Error('boom') }`,
      '/src/pages/index.vue': `<script setup lang="ts">
import {
  useWindowWidth,
  useLocalStorage,
  useTimer,
  useBroken,
} from '../composables/browser'

const { width } = useWindowWidth()
const { val } = useLocalStorage('theme', 'light')
const { ticks } = useTimer()
const broken = useBroken()
</script>
<template>
  <main>
    <p class="w">{{ width }}</p>
    <p class="ls">{{ val }}</p>
    <p class="t">{{ ticks }}</p>
    <p class="b">{{ broken }}</p>
  </main>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(page.html).toMatch(/<p class="w"[^>]*><\/p>/)
    expect(page.html).toMatch(/<p class="ls"[^>]*><\/p>/)
    expect(page.html).toMatch(/<p class="t"[^>]*><\/p>/)
    expect(page.html).toMatch(/<p class="b"[^>]*><\/p>/)

    const js = page.scripts[0]?.code ?? ''
    expect(js).toContain('useWindowWidth()')
    expect(js).toMatch(/useLocalStorage\(['"]theme['"],\s*['"]light['"]\)/)
    expect(js).toContain('useTimer()')
    expect(js).toContain('useBroken()')
  })

  it('never executes the module, global reads, opaque closures or async factories', async () => {
    const resolver = createMemoryResolver({
      '/src/hooks.ts': `import { ref as box } from '@vue-static-template/core/reactivity'
const getName = () => process.env.PATH
const shared = box(globalThis.process.env.PATH)
export function useShared() { return shared }
export function useIndirect() { return getName() }
export const useGlobal = () => globalThis.process.env.PATH
export async function useAsync() { throw Error('must never run') }
export const usePromise = () => Promise.reject('must never run')
export const useSafe = (n: number) => box(n * 2)`,
      '/src/index.vue': `<script setup lang="ts">
import * as hooks from './hooks'
const a = hooks.useIndirect()
const b = hooks.useGlobal()
const c = hooks.useAsync()
const d = hooks.usePromise()
const e = hooks.useShared()
const safe = hooks.useSafe(3)
</script>
<template><main><p>{{ a }}</p><p>{{ b }}</p><p>{{ c }}</p><p>{{ d }}</p><p>{{ e }}</p><b>{{ safe }}</b></main></template>`,
    })
    let loads = 0
    resolver.loadStaticData = async () => {
      loads++
      return {}
    }
    for (const run of [compilePage, compilePageBrowser]) {
      const p = await run({ entryFile: '/src/index.vue', resolver, format: false })
      expect(p.html.match(/<p[^>]*><\/p>/g)).toHaveLength(5)
      expect(p.html).toMatch(/<b[^>]*>6<\/b>/)
      expect(p.scripts[0]?.code).toContain('hooks.useAsync()')
    }
    expect(loads).toBe(0)
  })

  it('skips probing when composable arguments depend on reactive refs or template refs', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/useScaled.ts': `import {ref} from '@vue-static-template/core/reactivity'
export function useScaled(n: number) { return ref(n * 2) }`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useScaled } from '../composables/useScaled'

const base = ref(5)
const el = useTemplateRef<HTMLDivElement>('box')
const scaled = useScaled(base.value)
const fromEl = useScaled(el)
</script>
<template>
  <div ref="box">{{ scaled }} {{ fromEl }}</div>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(page.html.match(/<span data-bind="[^"]+"><\/span>/g)).toHaveLength(2)
  })
})

describe('STATIC_EVAL_ERROR hand-holding hint for browser-demoted variables', () => {
  it('suggests ref("default") + browser assignment or useXxx() when direct browser-global const is interpolated', async () => {
    const sfc = `<script setup lang="ts">
const theme = localStorage.getItem('theme')
</script>
<template>
  <p>{{ theme }}</p>
</template>`

    let caught: unknown
    try {
      await compilePage({
        entryFile: '/src/pages/index.vue',
        resolver: createMemoryResolver({ '/src/pages/index.vue': sfc }),
      })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = (caught as VueStaticCompileError).diagnostic
    expect(diag.code).toBe('STATIC_EVAL_ERROR')
    expect(diag.hint).toContain("const theme = ref('default')")
    expect(diag.hint).toContain('theme.value =')
    expect(diag.hint).toContain('useXxx()')
  })

  it('suggests ref("default") + browser assignment or useXxx() when helper-demoted staticConst is interpolated', async () => {
    const resolver = createComposableResolver(
      {
        '/src/utils/theme.ts': 'export function readTheme() {}',
        '/src/pages/index.vue': `<script setup lang="ts">
import { readTheme } from '../utils/theme'
const theme = readTheme()
const label = 'Current: ' + theme
</script>
<template>
  <p>{{ label }}</p>
</template>`,
      },
      {
        '/src/utils/theme.ts': {
          readTheme: () =>
            (globalThis as unknown as { localStorage: Storage }).localStorage.getItem('theme'),
        },
      },
    )

    let caught: unknown
    try {
      await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = (caught as VueStaticCompileError).diagnostic
    expect(diag.code).toBe('STATIC_EVAL_ERROR')
    expect(diag.hint).toContain("const theme = ref('default')")
    expect(diag.hint).toContain('theme.value =')
    expect(diag.hint).toContain('useXxx()')
  })

  it('skips probing composables that mutate module-shared refs during setup, while allowing toValue()', async () => {
    const resolver = createComposableResolver({
      '/src/composables/useUid.ts': `import { ref, toValue } from 'vite-plugin-vue-static'
const seq = ref(0)
export function useUid() {
  seq.value++
  return { id: ref(seq.value) }
}
export function useLabel(input: string) {
  return { label: ref(toValue(input)) }
}`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { useLabel, useUid } from '../composables/useUid'
const { id } = useUid()
const { label } = useLabel('hello')
</script>
<template>
  <p class="id">{{ id }}</p>
  <p class="label">{{ label }}</p>
</template>`,
    })
    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    // `useUid` mutates module-shared `seq` in setup -> must stay dynamic (not prerendered as "1")
    expect(res.html).toMatch(/<p class="id"[^>]*><\/p>/)
    // `useLabel` uses `toValue()` purely -> prerenders initial text
    expect(res.html).toMatch(/<p class="label"[^>]*>hello<\/p>/)
  })
})
