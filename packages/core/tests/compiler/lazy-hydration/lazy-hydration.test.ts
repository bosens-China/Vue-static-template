import { describe, expect, it } from 'vitest'
import { compilePageBrowser } from '../../../src/browser.js'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  checkSfc,
  compilePage,
  defineAsyncComponent,
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
  validateSfc,
  VueStaticCompileError,
} from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'

describe('lazy hydration compile-time parsing, validation & codegen', () => {
  it('registers compile-time-only stubs that throw if invoked at runtime', () => {
    for (const sym of [
      'defineAsyncComponent',
      'hydrateOnVisible',
      'hydrateOnIdle',
      'hydrateOnInteraction',
      'hydrateOnMediaQuery',
    ]) {
      expect(COMPILE_TIME_ONLY_SYMBOLS.has(sym)).toBe(true)
    }
    expect(() =>
      defineAsyncComponent({ loader: () => Promise.resolve({}), hydrate: hydrateOnIdle() }),
    ).toThrow(/compile-time/)
    expect(() => hydrateOnVisible({ rootMargin: '100px' })).toThrow(/compile-time/)
    expect(() => hydrateOnIdle(500)).toThrow(/compile-time/)
    expect(() => hydrateOnInteraction('click')).toThrow(/compile-time/)
    expect(() => hydrateOnMediaQuery('(max-width: 768px)')).toThrow(/compile-time/)
  })

  it('compiles all 3 hydration strategies with intact static HTML and dynamic import() in Node & Browser', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Comments.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const likes = ref(0)
function like() { likes.value++ }
</script>
<template><section class="comments"><p>Static Comments Heading</p><button @click="like">{{ likes }}</button></section></template>`,
      '/src/components/BackTop.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const active = ref(false)
function jump() { active.value = true }
</script>
<template><button class="back-top" @click="jump">Back to top ({{ active }})</button></template>`,
      '/src/components/MobileMenu.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template><nav class="mobile-menu"><button @click="toggle">Menu: {{ open }}</button></nav></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import {
  defineAsyncComponent,
  hydrateOnIdle,
  hydrateOnMediaQuery,
  hydrateOnVisible,
} from 'vite-plugin-vue-static'

const Comments = defineAsyncComponent({
  loader: () => import('../components/Comments.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '200px', threshold: 0.25 }),
})
const BackTop = defineAsyncComponent({
  loader: () => import('../components/BackTop.vue'),
  hydrate: hydrateOnIdle(2000),
})
const MobileMenu = defineAsyncComponent({
  loader: () => import('../components/MobileMenu.vue'),
  hydrate: hydrateOnMediaQuery('(max-width: 768px)'),
})
</script>
<template><main><Comments /><BackTop /><MobileMenu /></main></template>`,
    })

    for (const run of [compilePage, compilePageBrowser]) {
      const page = await run({ entryFile: '/src/pages/index.vue', resolver })

      expect(page.html).toContain('Static Comments Heading')
      expect(page.html).toMatch(/Back to top \(<span data-bind="back-top-t-1">false<\/span>\)/)
      expect(page.html).toMatch(/Menu: <span data-bind="mobile-menu-t-1">false<\/span>/)
      expect(page.html).toContain('data-c="comments-1"')
      expect(page.html).toContain('data-c="back-top-1"')
      expect(page.html).toContain('data-c="mobile-menu-1"')

      const code = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
      expect(code).not.toContain('import { initComments }')
      expect(code).not.toContain('import { initBackTop }')
      expect(code).not.toContain('import { initMobileMenu }')
      expect(code).not.toContain('safeMount')
      expect(code).toContain(
        "import { hydrateOnIdle, hydrateOnMediaQuery, hydrateOnVisible } from '../vendor/@vue-static-template/core/dom.js'",
      )
      expect(page.npmImports).toContain('@vue-static-template/core/dom')
      expect(code).toContain('hydrateOnVisible(')
      expect(code).toContain('import("../components/comments.js")')
      expect(code).toContain('"rootMargin":"200px"')
      expect(code).toContain('"threshold":0.25')
      expect(code).toContain('hydrateOnIdle(')
      expect(code).toContain('import("../components/back-top.js")')
      expect(code).toContain(', 2000)')
      expect(code).toContain('hydrateOnMediaQuery(')
      expect(code).toContain('import("../components/mobile-menu.js")')
      expect(code).toContain('"(max-width: 768px)"')

      for (const comp of ['comments.js', 'back-top.js', 'mobile-menu.js']) {
        expect(page.scripts.some((s) => s.fileName === `assets/js/components/${comp}`)).toBe(true)
      }
    }
  })

  it('skips hydration glue completely for pure-static (0 B JS) async components', async () => {
    const resolver = createMemoryResolver({
      '/src/components/PureCard.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><article class="pure-card"><h2>{{ title }}</h2></article></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
const PureCard = defineAsyncComponent({
  loader: () => import('../components/PureCard.vue'),
  hydrate: hydrateOnVisible(),
})
</script>
<template><PureCard title="Zero JS" /></template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    expect(page.html).toContain('class="pure-card"')
    expect(page.html).toContain('<h2>Zero JS</h2>')
    expect(page.html).not.toContain('data-c=')
    expect(page.scripts).toEqual([])
    expect(page.npmImports).toEqual([])
  })

  it('wires reactive parent props to lazy hydration handles in generated code', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LazyBadge.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { count } = defineProps<{ count: number }>()
const clicks = ref(0)
function bump() { clicks.value++ }
</script>
<template><button @click="bump">{{ count }}:{{ clicks }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible, ref } from 'vite-plugin-vue-static'
const LazyBadge = defineAsyncComponent({
  loader: () => import('../components/LazyBadge.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '50px' }),
})
const count = ref(1)
function inc() { count.value++ }
</script>
<template><button @click="inc">Inc</button><LazyBadge :count="count" /></template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    const entry = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!
    expect(entry.code).toContain('let __child1')
    expect(entry.code).toContain('__child1 = hydrateOnVisible(')
    expect(entry.code).toContain('__m.initLazyBadge(__el, { count })')
    expect(entry.code).toContain('__child1?.update({ count: count })')
  })

  it('rejects SPA-only options, dynamic loaders, missing hydrate, and stray strategy calls with INVALID_ASYNC_COMPONENT', () => {
    const invalidCases: Array<[string, string]> = [
      [
        'loadingComponent',
        `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
import Spinner from './Spinner.vue'
const C = defineAsyncComponent({ loader: () => import('./C.vue'), loadingComponent: Spinner, hydrate: hydrateOnVisible() })
</script><template><C /></template>`,
      ],
      [
        'errorComponent/delay/timeout/suspensible',
        `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnIdle } from 'vite-plugin-vue-static'
const C = defineAsyncComponent({ loader: () => import('./C.vue'), errorComponent: null, delay: 200, timeout: 3000, suspensible: false, hydrate: hydrateOnIdle() })
</script><template><C /></template>`,
      ],
      [
        'dynamic loader path',
        `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
const name = 'Comments'
const C = defineAsyncComponent({ loader: () => import(\`./\${name}.vue\`), hydrate: hydrateOnVisible() })
</script><template><C /></template>`,
      ],
      [
        'missing hydrate option',
        `<script setup lang="ts">
import { defineAsyncComponent } from 'vite-plugin-vue-static'
const C = defineAsyncComponent({ loader: () => import('./C.vue') })
</script><template><C /></template>`,
      ],
      [
        'shorthand loader without hydrate',
        `<script setup lang="ts">
import { defineAsyncComponent } from 'vite-plugin-vue-static'
const C = defineAsyncComponent(() => import('./C.vue'))
</script><template><C /></template>`,
      ],
      [
        'stray hydrateOnVisible call',
        `<script setup lang="ts">
import { hydrateOnVisible } from 'vite-plugin-vue-static'
const s = hydrateOnVisible()
</script><template><div>{{ s }}</div></template>`,
      ],
    ]

    for (const [label, sfc] of invalidCases) {
      let caught: unknown
      try {
        validateSfc(sfc, '/virtual/Invalid.vue')
      } catch (err) {
        caught = err
      }
      expect(caught, label).toBeInstanceOf(VueStaticCompileError)
      expect((caught as VueStaticCompileError).diagnostic.code, label).toBe(
        'INVALID_ASYNC_COMPONENT',
      )
    }

    const validSfc = `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
const Comments = defineAsyncComponent({
  loader: () => import('./Comments.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '200px' }),
})
</script>
<template><Comments /></template>`
    const checked = checkSfc(validSfc, { filename: '/virtual/Valid.vue' })
    expect(checked.ok).toBe(true)
    expect(checked.errors).toEqual([])
    expect(checked.warnings).toEqual([])
  })

  it.each([
    [`'click'`, ['click']],
    [`['pointerenter', 'focusin', 'focusin']`, ['pointerenter', 'focusin']],
    ['', null],
    ['[]', null],
    [`['click', name]`, null],
    [`'click', 'input'`, null],
  ])('parses hydrateOnInteraction(%s)', async (args, events) => {
    const page = `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnInteraction } from 'vite-plugin-vue-static'
const name = 'input'
const Menu = defineAsyncComponent({ loader: () => import('./Menu.vue'), hydrate: hydrateOnInteraction(${args}) })
</script>
<template><Menu /></template>`
    const run = compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/pages/index.vue': page,
        '/src/pages/Menu.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template><button @click="toggle">{{ open }}</button></template>`,
      }),
    })
    if (!events) {
      await expect(run).rejects.toMatchObject({ diagnostic: { code: 'INVALID_ASYNC_COMPONENT' } })
      return
    }
    const res = await run
    const code = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(code).toContain('import { hydrateOnInteraction } from')
    expect(code).toContain('import("../components/menu.js")')
    expect(code).toContain(JSON.stringify(events))
    expect(res.html).toContain('<button')
  })
})
