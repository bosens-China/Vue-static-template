import path from 'node:path'
import type {
  ComputedRef as VueComputedRef,
  Ref as VueRef,
  ShallowRef as VueShallowRef,
} from '@vue/reactivity'
import { describe, expect, it } from 'vitest'
import {
  compilePage,
  compileSfc,
  type ComputedRef,
  type Ref,
  type StaticDataResolver,
  type TemplateRef,
} from '../src/index.js'

function createMemResolver(
  files: Record<string, string>,
  dataModules: Record<string, Record<string, unknown>> = {},
): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('.')) return null
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), specifier))
      for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}.json`]) {
        if (candidate in files || candidate in dataModules) return candidate
      }
      return null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      if (filePath in dataModules) return dataModules[filePath]!
      throw new Error(`Unexpected Node execution of module: ${filePath}`)
    },
  }
}

describe('dogfooding audit regression suite (DF-01 ~ DF-10)', () => {
  it('DF-01: emits real ESM utils imports for external .ts functions without executing them in Node or turning them into void 0', async () => {
    const resolver = createMemResolver({
      '/src/utils/range.ts': `export function clampRangeValue(v: number) { return Math.min(100, Math.max(0, v)) }`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { clampRangeValue } from '../utils/range'
const val = ref(50)
function apply(n: number) {
  val.value = clampRangeValue(n)
}
</script>
<template>
  <button @click="apply(150)">{{ val }}</button>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = res.scripts[0]!.code
    expect(js).toContain("import { clampRangeValue } from '../utils/range.js'")
    expect(js).not.toContain('const clampRangeValue = undefined')
    expect(js).not.toContain('reactivity')
    expect(res.localModules).toEqual([
      { fileName: 'assets/js/utils/range.js', sourcePath: '/src/utils/range.ts' },
    ])
  })

  it('DF-01 mixed module: uses static data at build time and ESM import for runtime helper functions', async () => {
    const resolver = createMemResolver(
      {
        '/src/utils/math.ts': `export const DEFAULT_MIN = 10; export function clamp(n: number) { return Math.max(10, n) }`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { DEFAULT_MIN, clamp } from '../utils/math'
const val = ref(DEFAULT_MIN)
function set(n: number) { val.value = clamp(n) }
</script>
<template>
  <div><span>Min: {{ DEFAULT_MIN }}</span><button @click="set(5)">{{ val }}</button></div>
</template>`,
      },
      {
        '/src/utils/math.ts': { DEFAULT_MIN: 10, clamp: (n: number) => Math.max(10, n) },
      },
    )

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('Min: 10')
    const js = res.scripts[0]!.code
    expect(js).toContain("import { clamp } from '../utils/math.js'")
    expect(js).toContain('let val = 10')
    expect(js).not.toContain('const clamp = undefined')
  })

  it('DF-02: disambiguates component script variants when static v-if produces different runtime JS', async () => {
    const resolver = createMemResolver({
      '/src/components/Showcase.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { kind } = defineProps<{ kind: 'a' | 'b' }>()
const count = ref(0)
function inc() { count.value++ }
</script>
<template>
  <section v-if="kind === 'a'"><button class="btn-a" @click="inc">A: {{ count }}</button></section>
  <section v-else><div class="box-b"><span class="label">B</span><button class="btn-b" @click="inc">{{ count }}</button></div></section>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Showcase from '../components/Showcase.vue'
</script>
<template><main><Showcase kind="a" /><Showcase kind="b" /></main></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const compScripts = res.scripts.filter((s) => s.fileName.startsWith('assets/js/components/'))
    expect(compScripts).toHaveLength(2)
    expect(compScripts[0]!.fileName).toBe('assets/js/components/showcase.js')
    expect(compScripts[1]!.fileName).toMatch(/^assets\/js\/components\/showcase-[0-9a-f]{8}\.js$/)

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain('initShowcase(')
    expect(pageJs).toContain('initShowcase2(')
  })

  it('DF-03: ignores export interface / export type so pure static components emit 0 B JS and interactive ones omit export {}', async () => {
    const staticTable = await compileSfc(
      `<script setup lang="ts">
export interface LuTableColumn { key: string; title: string }
export type TableAlign = 'left' | 'right'
const { cols = [] } = defineProps<{ cols?: LuTableColumn[]; align?: TableAlign }>()
</script>
<template><table><tr v-for="c in cols"><td>{{ c.title }}</td></tr></table></template>`,
      '/src/LuTable.vue',
      { props: { cols: [{ key: 'a', title: 'Alpha' }] }, format: false },
    )
    expect(staticTable.hasInteraction).toBe(false)
    expect(staticTable.js).toBe('')
    expect(staticTable.html).toContain('<td>Alpha</td>')

    const dynamicComp = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
export interface Opt { label: string }
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template><button @click="toggle">{{ open }}</button></template>`,
      '/src/LuSelect.vue',
      { format: false },
    )
    expect(dynamicComp.hasInteraction).toBe(true)
    expect(dynamicComp.js).not.toContain('export {}')
    expect(dynamicComp.js).not.toContain('export interface')
  })

  it('DF-04: Ref, ComputedRef, and TemplateRef are assignable to @vue/reactivity types (RefSymbol compatible)', () => {
    const assertRefAssignable = <T>(r: Ref<T>): VueRef<T> => r
    const assertComputedAssignable = <T>(c: ComputedRef<T>): VueComputedRef<T> => c
    const assertTemplateRefAssignable = <T extends Element | null>(
      t: TemplateRef<T>,
    ): Readonly<VueShallowRef<T>> => t
    expect(typeof assertRefAssignable).toBe('function')
    expect(typeof assertComputedAssignable).toBe('function')
    expect(typeof assertTemplateRefAssignable).toBe('function')
  })

  it('DF-05: evaluates `as const` assertions and synchronous external pure functions, and rejects top-level await clearly', async () => {
    const resolver = createMemResolver(
      {
        '/src/data/catalog.ts': '',
        '/src/pages/doc.vue': `<script setup lang="ts">
import { findComponentBySlug } from '../data/catalog'
const { slug } = defineProps<{ slug: string }>()
const align = 'right' as const
const doc = findComponentBySlug(slug)
</script>
<template><article :data-align="align"><h1>{{ doc.title }}</h1></article></template>`,
      },
      {
        '/src/data/catalog.ts': {
          findComponentBySlug: (slug: string) => ({ title: `Doc: ${slug}` }),
        },
      },
    )

    const res = await compilePage({
      entryFile: '/src/pages/doc.vue',
      props: { slug: 'lu-button' },
      resolver,
      format: false,
    })
    expect(res.html).toContain('data-align="right"')
    expect(res.html).toContain('<h1>Doc: lu-button</h1>')
    expect(res.scripts).toHaveLength(0)

    await expect(
      compileSfc(
        `<script setup lang="ts">
const html = await Promise.resolve('<p>hi</p>')
</script>
<template><div v-html="html" /></template>`,
        '/src/BadAwait.vue',
      ),
    ).rejects.toThrow(/NO_TOP_LEVEL_AWAIT/)

    await expect(
      compileSfc(
        `<script setup lang="ts">
for await (const chunk of ([] as unknown as AsyncIterable<string>)) { console.log(chunk) }
</script>
<template><div /></template>`,
        '/src/BadForAwait.vue',
      ),
    ).rejects.toThrow(/NO_TOP_LEVEL_AWAIT/)

    // `await` inside an async event handler remains valid
    const asyncHandler = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const done = ref(false)
async function run() {
  await Promise.resolve()
  done.value = true
}
</script>
<template><button @click="run">{{ done }}</button></template>`,
      '/src/AsyncHandler.vue',
      { format: false },
    )
    expect(asyncHandler.hasInteraction).toBe(true)
  })

  it('DF-06: folds ref(STATIC_DATA.length) at compile time without bundling the static catalog', async () => {
    const bigCatalog = Array.from({ length: 18 }, (_, i) => ({
      slug: `comp-${i}`,
      description: 'long static catalog metadata entry',
    }))
    const resolver = createMemResolver(
      {
        '/src/data/catalog.json': JSON.stringify(bigCatalog),
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import catalog from '../data/catalog.json'
const matchCount = ref(catalog.length)
function reset() { matchCount.value = 0 }
</script>
<template><button @click="reset">{{ matchCount }}</button></template>`,
      },
      {
        '/src/data/catalog.json': { default: bigCatalog },
      },
    )

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = res.scripts[0]!.code
    expect(js).toContain('let matchCount = 18')
    expect(js).not.toContain('long static catalog metadata entry')
    expect(js).not.toContain('const catalog =')
  })

  it('DF-07: upgrades static child with dynamic prop to reactive update and still warns when dynamic prop is unused', async () => {
    const resolver = createMemResolver({
      '/src/components/LuProgress.vue': `<script setup lang="ts">
const { value = 0 } = defineProps<{ value?: number }>()
</script>
<template><progress :value="value" max="100"></progress></template>`,
      '/src/components/StaticBanner.vue': `<script setup lang="ts">
const { value = 0, show = false } = defineProps<{ value?: number; show?: boolean }>()
</script>
<template><div><span v-if="show">{{ value }}</span><span>Static</span></div></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuProgress from '../components/LuProgress.vue'
const heroProgress = ref(72)
</script>
<template><LuProgress :value="heroProgress" /></template>`,
      '/src/pages/ignored.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import StaticBanner from '../components/StaticBanner.vue'
const heroProgress = ref(72)
</script>
<template><StaticBanner :value="heroProgress" :show="false" /></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('value="72"')
    expect(res.warnings).toBeUndefined()
    const progressJs =
      res.scripts.find((s) => s.fileName === 'assets/js/components/lu-progress.js')?.code ?? ''
    expect(progressJs).toContain('update(__next)')
    expect(progressJs).toContain('setAttribute("value"')

    const ignored = await compilePage({
      entryFile: '/src/pages/ignored.vue',
      resolver,
      format: false,
    })
    expect(ignored.warnings).toHaveLength(1)
    expect(ignored.warnings![0]!.code).toBe('STATIC_CHILD_DYNAMIC_PROP')
    expect(ignored.warnings![0]!.line).toBe(6)
    expect(ignored.warnings![0]!.message).toContain('StaticBanner')
  })

  it('DF-09: hoists data-list onto <tbody> for sole slot dynamic v-for and uses display:contents span for inline siblings', async () => {
    const resolver = createMemResolver({
      '/src/components/LuTable.vue': `<template><table><tbody><slot name="body" /></tbody></table></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuTable from '../components/LuTable.vue'
const rows = ref(['A', 'B'])
const pages = ref([1, 2, 3])
</script>
<template>
  <div>
    <LuTable>
      <template #body><tr v-for="r in rows"><td>{{ r }}</td></tr></template>
    </LuTable>
    <nav><button>Prev</button><button v-for="p in pages">{{ p }}</button><button>Next</button></nav>
  </div>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toMatch(
      /<tbody data-list="index-list-1"><tr><td>A<\/td><\/tr><tr><td>B<\/td><\/tr><\/tbody>/,
    )
    expect(res.html).not.toContain('<tbody><div data-list')
    expect(res.html).toContain('<span data-list="index-list-2" style="display: contents">')
  })

  it('DF-10: fixes nested interactive root data-c order, forwarded ref targeting, and semicolon-free ASI hazards', async () => {
    const resolver = createMemResolver({
      '/src/components/InnerSwitch.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const on = ref(false)
function toggle() { on.value = !on.value }
</script>
<template><label class="sw"><input type="checkbox" @change="toggle" /></label></template>`,
      '/src/components/WrapSwitch.vue': `<script setup lang="ts">
import InnerSwitch from './InnerSwitch.vue'
</script>
<template><InnerSwitch /></template>`,
      '/src/components/ThemeModeSwitch.vue': `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
import WrapSwitch from './WrapSwitch.vue'
const host = useTemplateRef('sw')
function inspect() { return host.value?.tagName }
</script>
<template><WrapSwitch ref="sw" @click="inspect" /></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ThemeModeSwitch from '../components/ThemeModeSwitch.vue'
const fontSize = ref(14)
function reset() {
  fontSize.value = 14
  ;['--ui-blue', '--ui-radius'].forEach((k) => document.documentElement.style.removeProperty(k))
}
</script>
<template><main><ThemeModeSwitch /><button @click="reset">{{ fontSize }}</button></main></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    // Outer wrapper holds theme-mode-switch-1, containing namespaced wrap-switch & inner-switch
    const themeIdx = res.html.indexOf('data-c="theme-mode-switch-1"')
    const wrapIdx = res.html.indexOf('data-c="theme-mode-switch--wrap-switch-1"')
    const innerIdx = res.html.indexOf('data-c="wrap-switch--inner-switch-1"')
    expect(themeIdx).toBeGreaterThan(-1)
    expect(wrapIdx).toBeGreaterThan(themeIdx)
    expect(innerIdx).toBeGreaterThan(wrapIdx)

    // Forwarded ref on interactive single-root child must querySelector, not bind outer display:contents wrapper
    const themeJs = res.scripts.find((s) => s.fileName.includes('theme-mode-switch'))!.code
    expect(themeJs).toMatch(/root\.querySelector\(['"]\[data-ref=\\?"sw\\?"\]['"]\)/)

    // ASI: updateFontSize(); must NOT merge into updateFontSize()["--ui-blue"...]
    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain('updateFontSize();')
    expect(pageJs).not.toMatch(/updateFontSize\(\)\s*\[/)
  })
})
