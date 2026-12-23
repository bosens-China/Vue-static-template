import { describe, expect, it } from 'vitest'
import { compilePageBrowser, compileSfcBrowser } from '../../src/browser.js'
import { compilePage, compileSfc } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('composables and on-demand lightweight signal runtime', () => {
  it('keeps simple ref/computed components at 0 B reactivity runtime', async () => {
    const sfc = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)

function inc() {
  count.value++
}
</script>
<template>
  <button type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`
    const res = await compileSfc(sfc, '/virtual/SimpleCounter.vue')
    expect(res.usedNpmPackages).toEqual([])
    expect(res.js).not.toContain('@vue-static-template/core/reactivity')
    expect(res.js).toContain('let count = 1')
    expect(res.js).toContain('function updateCount()')
  })

  it('compiles local/alias composable imports into shared composables/*.js without executing them in Node', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/useDark.ts': `export function useDark() { throw new Error('must not run in Node') }`,
      '/src/components/UiButton.vue': `<template><button type="button"><slot /></button></template>`,
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useDark } from '@/composables/useDark'
import UiButton from './UiButton.vue'

const { isDark, toggle } = useDark()
const label = computed(() => (isDark.value ? 'Light' : 'Dark'))
</script>
<template>
  <UiButton :aria-label="label" @click="toggle">
    <span v-show="isDark">Sun</span>
    <span v-show="!isDark">Moon</span>
  </UiButton>
</template>
`,
      '/src/pages/index.vue': `<script setup lang="ts">
import ThemeToggle from '../components/ThemeToggle.vue'
</script>
<template>
  <main><ThemeToggle /></main>
</template>
`,
    })

    for (const run of [compilePage, compilePageBrowser]) {
      const page = await run({
        entryFile: '/src/pages/index.vue',
        resolver,
      })

      expect(page.npmImports).toContain('@vue-static-template/core/reactivity')
      expect(page.localModules).toEqual([
        {
          fileName: 'assets/js/composables/use-dark.js',
          sourcePath: '/src/composables/useDark.ts',
        },
      ])
      expect(page.usedFiles).toContain('/src/composables/useDark.ts')

      const toggleJs = page.scripts.find(
        (s) => s.fileName === 'assets/js/components/theme-toggle.js',
      )
      expect(toggleJs).toBeDefined()
      expect(toggleJs?.code).toContain(
        "import { batch, computed, effect, unref } from '../vendor/@vue-static-template/core/reactivity.js'",
      )
      expect(toggleJs?.code).toMatch(
        /import \{ useDark \} from ['"]\.\.\/composables\/use-dark\.js['"]/,
      )
      expect(toggleJs?.code).toContain('const { isDark, toggle } = useDark()')
      expect(toggleJs?.code).toContain('effect(() =>')
      expect(toggleJs?.code).toContain('unref(label)')
      expect(toggleJs?.code).toContain('unref(isDark)')
      expect(toggleJs?.code).toContain(
        '.addEventListener("click", (event) => batch(() => { toggle(event) }))',
      )
    }
  })

  it('preserves ref and useTemplateRef as { value } objects so they can be passed directly into hooks', async () => {
    const resolver = createMemoryResolver({
      '/src/composables/useDialog.ts': `export function useDialog() { return {} }`,
      '/src/composables/useDebounce.ts': `export function useDebounce() { return {} }`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useDialog } from '../composables/useDialog'
import { useDebounce } from '../composables/useDebounce'

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const { open, close, handleBackdropClick } = useDialog(dialogEl)
const query = ref('')
const debounced = useDebounce(query, 200)
</script>
<template>
  <div>
    <button type="button" @click="open">Open</button>
    <input v-model="query" type="text" />
    <span>{{ debounced }}</span>
    <dialog ref="dialogEl" @click="handleBackdropClick">
      <button type="button" @click="close">Close</button>
    </dialog>
  </div>
</template>
`,
    })

    const page = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
    })

    const js = page.scripts[0]?.code ?? ''
    expect(js).toContain(
      "import { batch, effect, ref, unref } from '../vendor/@vue-static-template/core/reactivity.js'",
    )
    expect(js).toMatch(/import \{ useDialog \} from ['"]\.\.\/composables\/use-dialog\.js['"]/)
    expect(js).toMatch(/import \{ useDebounce \} from ['"]\.\.\/composables\/use-debounce\.js['"]/)
    expect(js).toContain('const dialogEl = { value: dialogElEl }')
    expect(js).toContain('const query = ref(')
    expect(js).toContain('useDialog(dialogEl)')
    expect(js).toContain('useDebounce(query, 200)')
    expect(js).toContain('query.value = ')
    expect(js).toContain('unref(debounced)')
  })

  it('upgrades components using watch or watchEffect to signal runtime automatically (Node and Browser)', async () => {
    const sfc = `<script setup lang="ts">
import { ref, watch, watchEffect } from 'vite-plugin-vue-static'

const count = ref(0)
const state = useCounter(count)

watch(count, (val) => {
  console.log(val)
})

watchEffect(() => {
  document.title = String(count.value)
})

function bump() {
  count.value++
}
</script>
<template>
  <div>
    <button type="button" @click="bump">{{ count }} / {{ state.label }}</button>
    <p v-if="count > 0">Positive</p>
  </div>
</template>
`
    for (const run of [compileSfc, compileSfcBrowser]) {
      const res = await run(sfc, '/virtual/WatchDemo.vue')
      expect(res.usedNpmPackages).toEqual(['@vue-static-template/core/reactivity'])
      expect(res.js).toContain(
        "import { batch, effect, ref, unref, watch, watchEffect } from '../vendor/@vue-static-template/core/reactivity.js'",
      )
      expect(res.js).toContain('const count = ref(0)')
      expect(res.js).toContain('watch(count, (val) =>')
      expect(res.js).toContain('watchEffect(() =>')
      expect(res.js).toContain('unref(unref(state).label)')
      expect(res.js).toContain('renderIf1(__init1)')
    }
  })

  it('avoids duplicate identifier collisions for useTemplateRef, preserves optional chaining, and tracks higher-order reactivity helpers', async () => {
    const sfc = `<script setup lang="ts">
import { effect, ref, unref, useTemplateRef } from 'vite-plugin-vue-static'

const dialogEl = useTemplateRef<HTMLDialogElement>('dialog')
const user = useCurrentUser()
const items = [ref('a'), ref('b')]
const values = items.map(unref)

effect(() => {
  console.log(values.length)
})

function open() {
  dialogEl.value?.showModal()
}
</script>
<template>
  <div>
    <span>{{ user?.name }}</span>
    <dialog ref="dialog" @click="open">Hi</dialog>
  </div>
</template>
`
    const res = await compileSfc(sfc, '/virtual/EdgeCases.vue')
    // Must not emit two `const dialogEl = ...` in the same scope
    expect(res.js.match(/\bconst dialogEl\b/g)).toHaveLength(1)
    expect(res.js).toContain('const __dialogEl = document.querySelector')
    expect(res.js).toContain('const dialogEl = { value: __dialogEl }')
    expect(res.js).toContain(
      'if (__dialogEl) __dialogEl.addEventListener("click", (event) => batch(() => { open(event) }))',
    )
    // Must preserve optional chaining
    expect(res.js).toContain('unref(unref(user)?.name)')
    // Must include batch, effect & unref in reactivity import
    expect(res.js).toContain(
      "import { batch, effect, ref, unref } from '../vendor/@vue-static-template/core/reactivity.js'",
    )
    // Verify generated JS parses cleanly with zero SyntaxError
    expect(() => new Function(res.js.replace(/^\s*import\s+.*$/gm, ''))).not.toThrow()
  })

  it('serializes undefined static props and v-bind object entries without crashing (BUG #2)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Widget.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { initial = 10, label = 'x' } = defineProps<{ initial?: number; label?: string }>()
const n = ref(initial)
function bump() { n.value++ }
</script>
<template><button @click="bump">{{ label }}: {{ n }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Widget from '../components/Widget.vue'
const { count } = defineProps<{ count: number }>()
const spread = { initial: undefined, label: 'spread' }
</script>
<template>
  <main>
    <Widget :initial="count" />
    <Widget v-bind="spread" />
  </main>
</template>`,
    })

    for (const run of [compilePage, compilePageBrowser]) {
      const res = await run({
        entryFile: '/src/pages/index.vue',
        props: {},
        resolver,
        format: false,
      })
      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(pageJs).toContain('initial: undefined')
      expect(() => new Function(pageJs.replace(/^\s*import\s+.*$/gm, ''))).not.toThrow()
    }
  })

  it('emits useXxx naming hint for destructured non-useXxx composable calls (BUG #4)', async () => {
    const { ref } = await import('../../src/runtime/reactivity.js')
    const makeResolver = (source: string, exportVal: () => unknown) => ({
      resolveImport(spec: string) {
        return spec === './counter' ? '/src/utils/counter.ts' : null
      },
      readFile(filePath: string) {
        if (filePath === '/src/pages/index.vue') return source
        throw new Error(`Missing file: ${filePath}`)
      },
      async loadStaticData(filePath: string) {
        if (filePath === '/src/utils/counter.ts') return { createCounter: exportVal }
        throw new Error(`Missing static data: ${filePath}`)
      },
    })

    const cases = [
      {
        label: 'object destructuring',
        script: `const { count } = createCounter()`,
        factory: () => ({ count: ref(0) }),
      },
      {
        label: 'array destructuring',
        script: `const [count] = createCounter()`,
        factory: () => [ref(0)],
      },
      {
        label: 'object destructuring referenced by static const',
        script: `const { count } = createCounter()\nconst double = count * 2`,
        factory: () => ({ count: ref(0) }),
      },
    ]

    for (const c of cases) {
      const source = `<script setup lang="ts">
import { createCounter } from './counter'
${c.script}
</script>
<template><p>{{ count }}</p></template>`
      await expect(
        compilePage({
          entryFile: '/src/pages/index.vue',
          resolver: makeResolver(source, c.factory),
        }),
        c.label,
      ).rejects.toMatchObject({
        diagnostic: {
          code: 'NON_SERIALIZABLE_STATIC_VALUE',
          message: expect.stringContaining('`createCounter` -> `useCounter`'),
          hint: expect.stringContaining('rename `createCounter` to `useCounter`'),
        },
      })
    }
  })
})
