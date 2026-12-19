import { describe, expect, it } from 'vitest'
import {
  compileSfcBrowser,
  computed as browserComputed,
  definePageMeta as browserDefinePageMeta,
  ref as browserRef,
  useId as browserUseId,
  useTemplateRef as browserUseTemplateRef,
} from '../../src/browser.js'
import {
  VueStaticCompileError,
  compilePage,
  compileSfc,
  computed,
  definePageMeta,
  ref,
  useId,
  useTemplateRef,
} from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

const MACRO_IMPORT_SOURCES = [
  'vite-plugin-vue-static',
  '@vue-static-template/node',
  '@vue-static-template/core',
  '@vue-static-template/core/browser',
] as const

describe('explicit compile-time macro imports & erasure', () => {
  it('erases compile-time imports from all framework packages with 0 B vendor import (Node and Browser)', async () => {
    for (const sourcePkg of MACRO_IMPORT_SOURCES) {
      const sfc = `<script setup lang="ts">
import {
  ref,
  computed,
  useTemplateRef,
  useId,
  definePageMeta,
  type Ref,
  type ComputedRef,
  type TemplateRef,
  type PageMeta,
} from '${sourcePkg}'

const meta: PageMeta = { title: 'Macro Imports' }
definePageMeta({ title: 'Macro Imports' })
const fieldId = useId()
const count: Ref<number> = ref(1)
const doubled: ComputedRef<number> = computed(() => count.value * 2)
const box: TemplateRef<HTMLDivElement | null> = useTemplateRef<HTMLDivElement>('box')

function increment() {
  count.value++
  if (box.value) box.value.dataset.count = String(doubled.value)
}
</script>
<template>
  <div ref="box" :id="fieldId">
    <span>{{ count }} / {{ doubled }}</span>
    <button type="button" @click="increment">+1</button>
  </div>
</template>
`

      for (const runtime of ['node', 'browser'] as const) {
        const res =
          runtime === 'browser'
            ? await compileSfcBrowser(sfc, '/virtual/MacroImports.vue')
            : await compileSfc(sfc, '/virtual/MacroImports.vue')

        expect(res.usedNpmPackages).toEqual([])
        expect(res.hasInteraction).toBe(true)
        expect(res.js).not.toContain(sourcePkg)
        expect(res.js).not.toMatch(/^\s*import\s+/m)
        expect(res.js).toContain('let count = 1')
        expect(res.js).toMatch(/document\.querySelector\(['"]\[data-ref=\\?"box\\?"\]['"]\)/)
        expect(res.html).toContain('id="v-id-1"')
        expect(res.html).not.toContain('Macro Imports')
      }
    }
  })

  it('keeps pure static pages with explicit definePageMeta and useId imports at 0 B JS', async () => {
    const resolver = createMemoryResolver({
      '/pages/about.vue': `<script setup lang="ts">
import { definePageMeta, useId } from 'vite-plugin-vue-static'

definePageMeta({ title: 'About Us', description: 'Zero JS page' })
const headingId = useId()
</script>
<template>
  <main>
    <h1 :id="headingId">About</h1>
  </main>
</template>
`,
    })

    const page = await compilePage({
      entryFile: '/pages/about.vue',
      resolver,
    })

    expect(page.meta).toEqual({ title: 'About Us', description: 'Zero JS page' })
    expect(page.scripts).toEqual([])
    expect(page.npmImports).toEqual([])
    expect(page.html).toContain('<h1 id="v-id-1">About</h1>')
  })

  it('handles mixed imports by retaining runtime symbols and stripping compile-time primitives (Node and Browser)', async () => {
    const mixedSfc = `<script setup lang="ts">
import {
  compileSfcBrowser,
  ref,
  computed,
  type Ref,
  type CompileSfcOptions,
} from '@vue-static-template/core/browser'

const source: Ref<string> = ref('<template><p>hi</p></template>')
const length = computed(() => source.value.length)
const output = ref('')

async function run() {
  const opts: CompileSfcOptions = { format: true }
  const res = await compileSfcBrowser(source.value, 'Demo.vue', opts)
  output.value = res.html + ':' + length.value
}
</script>
<template>
  <button type="button" @click="run">{{ output }}</button>
</template>
`

    for (const runtime of ['node', 'browser'] as const) {
      const res =
        runtime === 'browser'
          ? await compileSfcBrowser(mixedSfc, '/virtual/Mixed.vue')
          : await compileSfc(mixedSfc, '/virtual/Mixed.vue')

      expect(res.usedNpmPackages).toEqual(['@vue-static-template/core/browser'])
      expect(res.js).toContain(
        "import { compileSfcBrowser } from '../vendor/@vue-static-template/core/browser.js'",
      )
      expect(res.js).not.toMatch(/import\s*\{[^}]*\b(ref|computed|Ref|CompileSfcOptions)\b/)
      expect(res.js).toMatch(/let source = ['"]<template><p>hi<\/p><\/template>['"]/)
    }
  })

  it('handles aliased and default mixed imports from framework packages cleanly', async () => {
    const sfc = `<script setup lang="ts">
import vueStatic, { ref } from 'vite-plugin-vue-static'
import { compileSfcBrowser as compileInBrowser, computed } from '@vue-static-template/core/browser'

const count = ref(1)
const doubled = computed(() => count.value * 2)

function inspect() {
  console.log(vueStatic, compileInBrowser, doubled.value)
}
</script>
<template>
  <button type="button" @click="inspect">{{ count }}</button>
</template>
`

    const res = await compileSfc(sfc, '/virtual/AliasedMixed.vue')
    expect(res.usedNpmPackages).toEqual([
      'vite-plugin-vue-static',
      '@vue-static-template/core/browser',
    ])
    expect(res.js).toContain("import vueStatic from '../vendor/vite-plugin-vue-static.js'")
    expect(res.js).toContain(
      "import { compileSfcBrowser as compileInBrowser } from '../vendor/@vue-static-template/core/browser.js'",
    )
    expect(res.js).not.toMatch(/import\s+[^;\n]*\b(ref|computed)\b/)
  })

  it('continues to compile bare unimported calls for unplugin-auto-import compatibility', async () => {
    const resolver = createMemoryResolver({
      '/pages/auto.vue': `<script setup lang="ts">
definePageMeta({ title: 'Auto Imported' })
const fieldId = useId()
const count = ref(2)
const triple = computed(() => count.value * 3)
const btn = useTemplateRef<HTMLButtonElement>('btn')

function bump() {
  count.value++
  if (btn.value) btn.value.dataset.v = String(triple.value)
}
</script>
<template>
  <button ref="btn" :id="fieldId" type="button" @click="bump">{{ count }} / {{ triple }}</button>
</template>
`,
    })

    const page = await compilePage({
      entryFile: '/pages/auto.vue',
      resolver,
    })

    expect(page.meta).toEqual({ title: 'Auto Imported' })
    expect(page.npmImports).toEqual([])
    expect(page.html).toContain('id="v-id-1"')
    expect(page.scripts).toHaveLength(1)
    expect(page.scripts[0]?.code).toContain('let count = 2')
  })

  it('rejects runtime imports from vue while allowing pure type imports and preserving call validation (Node and Browser)', async () => {
    const unsupportedVueCases = [
      `import { ref } from 'vue'\nconst count = ref(0)`,
      `import { onMounted } from 'vue'`,
      `import { reactive } from 'vue'`,
      `import { type Ref, ref } from 'vue'\nconst count: Ref<number> = ref(0)`,
      `import Vue from 'vue'`,
      `import * as Vue from 'vue'`,
      `import 'vue'`,
    ]

    for (const scriptBody of unsupportedVueCases) {
      const sfc = `<script setup lang="ts">\n${scriptBody}\n</script>\n<template><div>hi</div></template>`
      for (const runtime of ['node', 'browser'] as const) {
        let caught: unknown
        try {
          if (runtime === 'browser') {
            await compileSfcBrowser(sfc, '/virtual/UnsupportedVue.vue')
          } else {
            await compileSfc(sfc, '/virtual/UnsupportedVue.vue')
          }
        } catch (err) {
          caught = err
        }
        expect(caught).toBeInstanceOf(VueStaticCompileError)
        expect((caught as VueStaticCompileError).diagnostic.code).toBe('UNSUPPORTED_VUE_IMPORT')
      }
    }

    const typeOnlyVueCases = [
      `import type { Ref } from 'vue'\ntype NumRef = Ref<number>`,
      `import { type Ref } from 'vue'\ntype NumRef = Ref<number>`,
    ]

    for (const scriptBody of typeOnlyVueCases) {
      const sfc = `<script setup lang="ts">\n${scriptBody}\n</script>\n<template><div>hi</div></template>`
      for (const runtime of ['node', 'browser'] as const) {
        const res =
          runtime === 'browser'
            ? await compileSfcBrowser(sfc, '/virtual/VueTypeOnly.vue')
            : await compileSfc(sfc, '/virtual/VueTypeOnly.vue')
        expect(res.hasInteraction).toBe(false)
        expect(res.js).toBe('')
        expect(res.usedNpmPackages).toEqual([])
      }
    }

    await expect(
      compileSfc(
        `<script setup lang="ts">
onMounted(() => {})
</script>
<template><div>hi</div></template>`,
        '/virtual/Lifecycle.vue',
      ),
    ).rejects.toThrow(/NO_LIFECYCLE_HOOK/)

    await expect(
      compileSfc(
        `<script setup lang="ts">
const s = reactive({})
</script>
<template><div>hi</div></template>`,
        '/virtual/Reactive.vue',
      ),
    ).rejects.toThrow(/BANNED_VUE_API/)

    await expect(
      compileSfc(
        `<script setup lang="ts">
import { ref as myRef } from 'vite-plugin-vue-static'
const count = myRef(0)
</script>
<template><div>{{ count }}</div></template>`,
        '/virtual/AliasedMacro.vue',
      ),
    ).rejects.toThrow(/NO_ALIASED_MACRO_IMPORT/)
  })

  it('throws a compile-time-only error for macro stubs while allowing runtime ref/computed in composables', () => {
    const count = ref(1)
    const doubled = computed(() => count.value * 2)
    expect(doubled.value).toBe(2)
    count.value = 3
    expect(doubled.value).toBe(6)

    const bCount = browserRef(2)
    const bDoubled = browserComputed(() => bCount.value * 2)
    expect(bDoubled.value).toBe(4)

    const cases: Array<[string, () => unknown]> = [
      ['useTemplateRef', () => useTemplateRef('box')],
      ['useId', () => useId()],
      ['definePageMeta', () => definePageMeta({ title: 'Test' })],
      ['useTemplateRef', () => browserUseTemplateRef('box')],
      ['useId', () => browserUseId()],
      ['definePageMeta', () => browserDefinePageMeta({ title: 'Test' })],
    ]

    for (const [name, invoke] of cases) {
      expect(invoke).toThrowError(
        new RegExp(`\`${name}\\(\\)\` is a Vue Static Template compile-time primitive/macro`),
      )
      expect(invoke).toThrowError(/<script setup lang="ts">/)
    }
  })
})
