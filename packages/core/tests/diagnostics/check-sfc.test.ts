import { describe, expect, it } from 'vitest'
import {
  checkSfc as checkSfcBrowser,
  validateSfc as validateSfcBrowser,
} from '../../src/browser.js'
import { checkSfc } from '../../src/index.js'
import { DIAGNOSTIC_CATALOG } from '../../src/diagnostics/index.js'

describe('checkSfc structured non-throwing diagnostics', () => {
  it('collects script and template errors together in a single pass (Node & browser)', () => {
    const source = `<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
const count = ref(0)
onMounted(() => {})
watch(count, () => {}, { flush: 'pre' })
</script>
<template>
  <button @click="count++">{{ count }}</button>
</template>
`

    const nodeRes = checkSfc(source, { filename: 'Demo.vue' })
    const browserRes = checkSfcBrowser(source, { filename: 'Demo.vue' })

    for (const res of [nodeRes, browserRes]) {
      expect(res.ok).toBe(false)
      expect(res.warnings).toEqual([])
      const codes = res.errors.map((e) => e.code)
      expect(codes).toContain('UNSUPPORTED_VUE_IMPORT')
      expect(codes).toContain('NO_LIFECYCLE_HOOK')
      expect(codes).toContain('UNSUPPORTED_WATCH_FLUSH')
      expect(codes).toContain('NO_INLINE_EVENT_ASSIGNMENT')
      for (const err of res.errors) {
        expect(err.severity).toBe('error')
        expect(err.frame).toBeTruthy()
        expect(err.hint).toBeTruthy()
        expect(err.docsUrl).toBeTruthy()
      }
    }
  })

  it('returns ok: true with empty diagnostics for valid SFCs', () => {
    const source = `<script setup lang="ts">
import { ref, watch } from '@vue-static-template/core'
const count = ref(0)
watch(count, () => {}, { flush: 'post' })
function inc() {
  count.value++
}
</script>
<template>
  <button @click="inc">{{ count }}</button>
</template>
`
    const res = checkSfc(source, { filename: 'Valid.vue' })
    expect(res).toEqual({ ok: true, errors: [], warnings: [] })
  })

  it('emits exactly one diagnostic per invalid template directive or event expression', () => {
    const cases: Array<[string, string]> = [
      ['<template><div v-text="x"></div></template>', 'NO_V_TEXT'],
      ['<template><div v-memo="[x]"></div></template>', 'NO_V_MEMO'],
      ['<template><div v-once></div></template>', 'NO_V_ONCE'],
      ['<template><div v-foo="x"></div></template>', 'NO_CUSTOM_DIRECTIVE'],
      ['<template><button @click="() => {}"></button></template>', 'NO_ANONYMOUS_EVENT_HANDLER'],
      ['<template><button @click="count = 1"></button></template>', 'NO_INLINE_EVENT_ASSIGNMENT'],
      [
        '<template><button @click="(() => {})()"></button></template>',
        'NO_ANONYMOUS_EVENT_HANDLER',
      ],
    ]
    for (const [sfc, expectedCode] of cases) {
      const res = checkSfc(sfc, { filename: 'Single.vue' })
      expect(res.ok).toBe(false)
      expect(res.errors.map((e) => e.code)).toEqual([expectedCode])
    }
  })

  it('rejects malformed or non-top-level usePage() calls and validates browser validateSfc', () => {
    const badCalls = [
      `const path = usePage().pathname`,
      `const page = usePage('arg')`,
      `function read() { return usePage() }`,
      `const { params: { slug } } = usePage()`,
      `const { ...rest } = usePage()`,
      `const {} = usePage()`,
      `let page = usePage()`,
      `var page = usePage()`,
    ]
    for (const line of badCalls) {
      const sfc = `<script setup lang="ts">\nimport { usePage } from '@vue-static-template/core'\n${line}\n</script>\n<template><p>x</p></template>`
      const res = checkSfc(sfc, { filename: 'BadUsePage.vue' })
      expect(res.ok).toBe(false)
      expect(res.errors.some((e) => e.code === 'INVALID_USE_PAGE')).toBe(true)
      expect(() => validateSfcBrowser(sfc, 'BadUsePage.vue')).toThrow(/usePage/)
    }

    const okDestructure = `<script setup lang="ts">\nimport { usePage } from '@vue-static-template/core'\nconst { pathname, locale } = usePage()\n</script>\n<template><p>{{ pathname }} {{ locale }}</p></template>`
    expect(checkSfc(okDestructure, { filename: 'OkUsePage.vue' }).ok).toBe(true)
  })

  it('uses canonical /framework/ site documentation slugs in DIAGNOSTIC_CATALOG', () => {
    const obsolete = [
      '/docs/sfc-syntax.html',
      '/docs/routing-and-data.html',
      '/docs/styling-and-assets.html',
      '/docs/migration-and-troubleshooting.html',
    ]
    for (const entry of Object.values(DIAGNOSTIC_CATALOG)) {
      expect(obsolete).not.toContain(entry.docsPath)
      expect(entry.docsPath).toMatch(/^\/framework\/(?:docs|api)\//)
    }
    expect(DIAGNOSTIC_CATALOG.INVALID_PAGE_META!.hint).toContain('canonical')
    expect(DIAGNOSTIC_CATALOG.INVALID_PAGE_META!.hint).toContain('links')
    expect(DIAGNOSTIC_CATALOG.EXTERNAL_COMPILE_ONLY_MACRO!.hint).toContain('href()')
    expect(DIAGNOSTIC_CATALOG.EXTERNAL_COMPILE_ONLY_MACRO!.hint).toContain('defineAsyncComponent()')
    expect(DIAGNOSTIC_CATALOG.EXTERNAL_COMPILE_ONLY_MACRO!.hint).toContain('hydrateOn*()')
  })

  it('reports style diagnostics alongside script and template diagnostics without masking (BUG #3)', () => {
    const source = `<script setup lang="ts">
import { ref, watch } from '@vue-static-template/core'
const count = ref(0)
const color = 'red'
function onChange() {}
watch(count, onChange, { flush: 'pre' })
</script>
<template>
  <button class="box" @click="count++">{{ color }}</button>
</template>
<style lang="scss">.legacy { color: blue; }</style>
<style scoped>.box { color: v-bind(color); }</style>
`
    for (const res of [
      checkSfc(source, { filename: 'WatchStyle.vue' }),
      checkSfcBrowser(source, { filename: 'WatchStyle.vue' }),
    ]) {
      expect(res.ok).toBe(false)
      const codes = res.errors.map((e) => e.code)
      expect(codes).toContain('NO_STYLE_PREPROCESSOR')
      expect(codes).toContain('NO_CSS_V_BIND')
      expect(codes).toContain('UNSUPPORTED_WATCH_FLUSH')
      expect(codes).toContain('NO_INLINE_EVENT_ASSIGNMENT')
      const cssDiag = res.errors.find((e) => e.code === 'NO_CSS_V_BIND')!
      expect(cssDiag.message).toContain('v-bind(color)')
      expect(cssDiag.hint).not.toContain('v-bind(accent)')
    }
  })

  it('suppresses cascading UNIMPORTED_COMPONENT when defineAsyncComponent fails validation', () => {
    const cases = [
      `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnInteraction } from 'vite-plugin-vue-static'
const LazyZero = defineAsyncComponent({
  loader: () => import('./Lazy.vue'),
  hydrate: hydrateOnInteraction(),
})
</script>
<template><LazyZero /></template>`,
      `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
const LazySpa = defineAsyncComponent({
  loader: () => import('./Lazy.vue'),
  hydrate: hydrateOnVisible(),
  delay: 200,
})
</script>
<template><LazySpa /></template>`,
      `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'
let LazyLet = defineAsyncComponent({
  loader: () => import('./Lazy.vue'),
  hydrate: hydrateOnVisible(),
})
</script>
<template><LazyLet /></template>`,
    ]

    for (const src of cases) {
      const res = checkSfc(src, { filename: 'InvalidAsync.vue' })
      expect(res.ok).toBe(false)
      const codes = res.errors.map((e) => e.code)
      expect(codes).toContain('INVALID_ASYNC_COMPONENT')
      expect(codes).not.toContain('UNIMPORTED_COMPONENT')
    }
  })
})
