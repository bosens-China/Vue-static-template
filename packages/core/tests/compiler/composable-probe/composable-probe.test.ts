import { describe, expect, it } from 'vitest'
import { compilePageBrowser } from '../../../src/browser.js'
import {
  compilePage,
  computed,
  ref,
  type StaticDataResolver,
  VueStaticCompileError,
} from '../../../src/index.js'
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
    const useCounter = (initial = 0) => {
      const count = ref(initial)
      const doubled = computed(() => count.value * 2)
      const inc = () => {
        count.value++
      }
      return { count, doubled, inc }
    }
    const useDirectCounter = (initial = 0) => ref(initial)

    const resolver = createComposableResolver(
      {
        '/src/composables/useCounter.ts': 'export function useCounter() {}',
        '/src/composables/useDirectCounter.ts': 'export function useDirectCounter() {}',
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
      },
      {
        '/src/composables/useCounter.ts': { useCounter },
        '/src/composables/useDirectCounter.ts': { useDirectCounter },
      },
    )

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
    const useTabs = (initial: string) => {
      const tab = ref(initial)
      const select = (next: string) => {
        tab.value = next
      }
      return { tab, select }
    }
    const useToggle = (initial: boolean) => {
      const open = ref(initial)
      const toggle = () => {
        open.value = !open.value
      }
      return [open, toggle] as const
    }

    const resolver = createComposableResolver(
      {
        '/src/composables/useTabs.ts': 'export function useTabs() {}',
        '/src/composables/useToggle.ts': 'export function useToggle() {}',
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
      },
      {
        '/src/composables/useTabs.ts': { useTabs },
        '/src/composables/useToggle.ts': { useToggle },
      },
    )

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
    const readFromBrowser = (key: string) =>
      (globalThis as unknown as { localStorage: Storage }).localStorage.getItem(key)
    const useWindowWidth = () => {
      const width = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)
      return { width }
    }
    const useLocalStorage = (key: string, fallback: string) => {
      const val = ref(readFromBrowser(key) ?? fallback)
      return { val }
    }
    const useTimer = () => {
      const ticks = ref(0)
      setInterval(() => {
        ticks.value++
      }, 1000)
      return { ticks }
    }
    const useBroken = () => {
      throw new Error('boom in probe')
    }

    const resolver = createComposableResolver(
      {
        '/src/composables/browser.ts': 'export {}',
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
      },
      {
        '/src/composables/browser.ts': {
          useWindowWidth,
          useLocalStorage,
          useTimer,
          useBroken,
        },
      },
    )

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

  it('skips probing when composable arguments depend on reactive refs or template refs', async () => {
    let callCount = 0
    const useScaled = (n: number) => {
      callCount++
      return ref(n * 2)
    }
    const resolver = createComposableResolver(
      {
        '/src/composables/useScaled.ts': 'export function useScaled() {}',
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
      },
      {
        '/src/composables/useScaled.ts': { useScaled },
      },
    )

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(callCount).toBe(0)
    expect(page.html).toContain('<div data-ref="box">')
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
})
