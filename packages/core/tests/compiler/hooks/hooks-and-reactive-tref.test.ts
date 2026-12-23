import { describe, expect, it } from 'vitest'
import { compilePageBrowser } from '../../../src/browser.js'
import { compilePage, compileSfc, inspectSfcReactivity } from '../../../src/index.js'
import * as domRuntime from '../../../src/runtime/dom/index.js'
import * as reactivityRuntime from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument } from '../../reliability/dom-harness.js'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'

const { nextTick, ref, isRef } = reactivityRuntime

function runCompiledModule(
  html: string,
  js: string,
  localModules: Record<string, Record<string, unknown>> = {},
): MiniDocument {
  const doc = new MiniDocument(html)
  const imported: Record<string, unknown> = {}
  const resolveMod = (spec: string): Record<string, unknown> => {
    if (spec.includes('@vue-static-template/core/reactivity')) {
      return reactivityRuntime as unknown as Record<string, unknown>
    }
    if (spec.includes('@vue-static-template/core/dom')) {
      return domRuntime as unknown as Record<string, unknown>
    }
    return localModules[spec.replace(/^(?:\.\.\/)+|^\.\//, '')] ?? {}
  }

  const stripped = js
    .replace(
      /^\s*import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
      (_m, alias: string, spec: string) => {
        imported[alias] = resolveMod(spec)
        return ''
      },
    )
    .replace(
      /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
      (_m, specs: string, spec: string) => {
        const mod = resolveMod(spec)
        for (const part of specs.split(',')) {
          const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
          imported[(rawAlias ?? rawName)!.trim()] = mod[rawName!.trim()]
        }
        return ''
      },
    )

  const fn = new Function('document', ...Object.keys(imported), stripped) as (
    ...args: unknown[]
  ) => void
  fn(doc, ...Object.values(imported))
  return doc
}

describe('Hooks (useXxx) flexibility & reactive dynamic useTemplateRef', () => {
  it('1. updates composable object/deep/indexed ref properties via safe isRef v-model setter without clobbering refs', async () => {
    const searchKeyword = ref('init')
    const formEmail = ref('ada@example.com')
    const nestedState = ref({ city: 'NY' })
    const pairFirst = ref('alpha')
    const searchObj = { keyword: searchKeyword, form: { email: formEmail }, nested: nestedState }
    const pairTuple = [pairFirst, () => (pairFirst.value = 'reset')]

    const resolver = createMemoryResolver({
      '/src/composables/useSearch.ts': `export function useSearch() { throw new Error('must not run in Node') }`,
      '/src/composables/usePair.ts': `export function usePair() { throw new Error('must not run in Node') }`,
      '/src/components/SearchBox.vue': `<script setup lang="ts">
const { modelValue = '' } = defineProps<{ modelValue?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()
function applyPreset() { emit('update:modelValue', 'preset-term') }
</script><template><button class="preset" @click="applyPreset">{{ modelValue }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import SearchBox from '../components/SearchBox.vue'
import { useSearch } from '../composables/useSearch'
import { usePair } from '../composables/usePair'
const search = useSearch()
const pair = usePair()
</script>
<template>
  <main>
    <input class="kw" v-model="search.keyword" />
    <input class="em" v-model.trim="search.form.email" />
    <input class="ct" v-model="search.nested.city" />
    <input class="p0" v-model="pair[0]" />
    <SearchBox v-model="search.keyword" />
    <p class="out">{{ search.keyword }}|{{ search.form.email }}|{{ search.nested.city }}|{{ pair[0] }}</p>
  </main>
</template>`,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const pageJs = page.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    const childJs = page.scripts.find(
      (s) => s.fileName === 'assets/js/components/search-box.js',
    )!.code
    expect(pageJs).toContain('isRef(')

    const childExports: Record<string, unknown> = {}
    const childCode = childJs
      .replace(/^\s*import\s+.*$/gm, '')
      .replace(/export\s+function\s+(\w+)/g, 'const $1 = __exports.$1 = function $1')
    const childFn = new Function('__exports', 'effect', 'ref', 'unref', childCode) as (
      ...args: unknown[]
    ) => void
    childFn(childExports, reactivityRuntime.effect, reactivityRuntime.ref, reactivityRuntime.unref)

    const pageDoc = runCompiledModule(page.html, pageJs, {
      'composables/use-search.js': { useSearch: () => searchObj },
      'composables/use-pair.js': { usePair: () => pairTuple },
      'components/search-box.js': childExports,
    })
    expect(pageDoc.querySelector('.out')!.textContent).toBe('init|ada@example.com|NY|alpha')

    pageDoc.querySelector('.kw')!.typeInput('vue-static')
    pageDoc.querySelector('.em')!.typeInput('  grace@example.com  ')
    pageDoc.querySelector('.ct')!.typeInput('SF')
    pageDoc.querySelector('.p0')!.typeInput('beta')

    expect(isRef(searchObj.keyword)).toBe(true)
    expect(isRef(searchObj.form.email)).toBe(true)
    expect(isRef(pairTuple[0])).toBe(true)
    expect(searchKeyword.value).toBe('vue-static')
    expect(formEmail.value).toBe('grace@example.com')
    expect(nestedState.value.city).toBe('SF')
    expect(pairFirst.value).toBe('beta')
    expect(pageDoc.querySelector('.out')!.textContent).toBe('vue-static|grace@example.com|SF|beta')

    pageDoc.querySelector('.preset')!.click()
    expect(isRef(searchObj.keyword)).toBe(true)
    expect(searchKeyword.value).toBe('preset-term')
    expect(pageDoc.querySelector('.out')!.textContent).toBe('preset-term|grace@example.com|SF|beta')
  })

  it('2. recognizes namespace composable calls (hooks.useXxx) and keeps module as local browser import', async () => {
    const sfc = `<script setup lang="ts">
import * as hooks from '@/composables/hooks'
const { count, inc } = hooks.useCounter()
const state = hooks.useCounter()
</script>
<template>
  <div>
    <button class="b1" @click="inc">{{ count }}</button>
    <button class="b2" @click="state.inc">{{ state.count }}</button>
  </div>
</template>`
    const resolver = createMemoryResolver({
      '/src/composables/hooks.ts': `export function useCounter() { throw new Error('must not run in Node') }`,
      '/src/pages/index.vue': sfc,
    })

    for (const run of [compilePage, compilePageBrowser]) {
      const page = await run({ entryFile: '/src/pages/index.vue', resolver, format: false })
      expect(page.npmImports).toContain('@vue-static-template/core/reactivity')
      expect(page.localModules).toEqual([
        { fileName: 'assets/js/composables/hooks.js', sourcePath: '/src/composables/hooks.ts' },
      ])
      const js = page.scripts[0]!.code
      expect(js).toMatch(/import \* as hooks from ['"]\.\.\/composables\/hooks\.js['"]/)
      const doc = runCompiledModule(page.html, js, {
        'composables/hooks.js': {
          useCounter() {
            const count = ref(1)
            return { count, inc: () => count.value++ }
          },
        },
      })
      expect(doc.querySelector('.b1')!.textContent).toBe('1')
      expect(doc.querySelector('.b2')!.textContent).toBe('1')
      doc.querySelector('.b1')!.click()
      doc.querySelector('.b2')!.click()
      doc.querySelector('.b2')!.click()
      expect(doc.querySelector('.b1')!.textContent).toBe('2')
      expect(doc.querySelector('.b2')!.textContent).toBe('3')
    }

    const report = inspectSfcReactivity(sfc)
    expect(report.mode).toBe('runtime')
    expect(report.reasons.some((r) => r.code === 'EXTERNAL_COMPOSABLE')).toBe(true)
  })

  it('3. unwraps indexed tuple access (pair[0], pair[idx]) and deep nested member chains on composable vars', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import { usePair, useProfile } from '../composables/store'
const pair = usePair()
const idx = ref(0)
const state = useProfile()
function nextIdx() { idx.value = 1 }
</script>
<template>
  <div>
    <p class="tuple">{{ pair[0] }}|{{ pair[idx] }}</p>
    <p class="deep">{{ state.user.name }}|{{ state.user.tags[1] }}|{{ state.opt?.label }}</p>
    <button class="flip" @click="pair[2]()">flip</button>
    <button class="next" @click="nextIdx">next</button>
    <button class="rename" @click="state.user.rename('Grace')">rename</button>
  </div>
</template>`
    const resolver = createMemoryResolver({
      '/src/composables/store.ts': `export function usePair() {} export function useProfile() {}`,
      '/src/pages/index.vue': sfc,
    })

    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = page.scripts[0]!.code
    expect(js).toContain('unref(unref(pair)[0])')
    expect(js).toContain('unref(unref(pair)[unref(idx)])')
    expect(js).toContain('unref(unref(unref(state).user).name)')
    expect(js).toContain('unref(unref(unref(unref(state).user).tags)[1])')
    expect(js).toContain('unref(unref(unref(state).opt)?.label)')

    const first = ref('one')
    const second = ref('two')
    const userName = ref('Ada')
    const opt = ref<{ label: ReturnType<typeof ref<string>> } | null>(null)
    const doc = runCompiledModule(page.html, js, {
      'composables/store.js': {
        usePair: () => [
          first,
          second,
          () => {
            first.value = 'ONE'
            opt.value = { label: ref('ready') }
          },
        ],
        useProfile: () => ({
          user: {
            name: userName,
            tags: ref(['vue', 'ts']),
            rename: (n: string) => (userName.value = n),
          },
          opt,
        }),
      },
    })

    expect(doc.querySelector('.tuple')!.textContent).toBe('one|one')
    expect(doc.querySelector('.deep')!.textContent).toBe('Ada|ts|')
    doc.querySelector('.next')!.click()
    expect(doc.querySelector('.tuple')!.textContent).toBe('one|two')
    doc.querySelector('.flip')!.click()
    expect(doc.querySelector('.tuple')!.textContent).toBe('ONE|two')
    expect(doc.querySelector('.deep')!.textContent).toBe('Ada|ts|ready')
    doc.querySelector('.rename')!.click()
    expect(doc.querySelector('.deep')!.textContent).toBe('Grace|ts|ready')
  })

  it('4a. compiles dynamic useTemplateRef in v-if as shallowRef for watch and watchEffect(onCleanup)', async () => {
    const events: string[] = []
    const watchLog: string[] = []
    const sfc = `<script setup lang="ts">
import { ref, useTemplateRef, watch, watchEffect } from '@vue-static-template/core'
const show = ref(false)
const chartEl = useTemplateRef<HTMLCanvasElement>('chartEl')
watchEffect((onCleanup) => {
  const el = chartEl.value
  if (!el) return
  events.push('mount:' + el.tagName + ':' + Boolean(el.parentNode))
  onCleanup(() => events.push('cleanup'))
})
watch(chartEl, (el, prev) => {
  watchLog.push((prev ? prev.tagName : 'null') + '->' + (el ? el.tagName : 'null'))
})
function toggle() { show.value = !show.value }
</script><template><button class="toggle" @click="toggle">Toggle</button><canvas v-if="show" ref="chartEl" class="chart"></canvas></template>`

    const { doc, js } = await mountCompiledPage(
      { '/src/pages/index.vue': sfc },
      '/src/pages/index.vue',
      { events, watchLog },
    )
    expect(js).toContain('shallowRef(')
    expect(events).toEqual([])
    const btn = doc.querySelector('.toggle')!
    btn.click()
    await nextTick()
    expect(events).toEqual(['mount:CANVAS:true'])
    expect(watchLog).toEqual(['null->CANVAS'])
    btn.click()
    await nextTick()
    expect(events).toEqual(['mount:CANVAS:true', 'cleanup'])
    expect(watchLog).toEqual(['null->CANVAS', 'CANVAS->null'])
    btn.click()
    await nextTick()
    expect(events).toEqual(['mount:CANVAS:true', 'cleanup', 'mount:CANVAS:true'])
    expect(watchLog).toEqual(['null->CANVAS', 'CANVAS->null', 'null->CANVAS'])
  })

  it('4b. syncs reactive dynamic useTemplateRef across v-if / v-else-if branch switches', async () => {
    const log: string[] = []
    const sfc = `<script setup lang="ts">
import { ref, useTemplateRef, watchEffect } from '@vue-static-template/core'
const mode = ref<'a' | 'b' | 'none'>('a')
const box = useTemplateRef<HTMLElement>('box')
watchEffect((onCleanup) => {
  const el = box.value
  if (!el) return
  log.push('mount:' + el.tagName)
  onCleanup(() => log.push('clean:' + el.tagName))
})
function toB() { mode.value = 'b' }
function toNone() { mode.value = 'none' }
</script><template><button class="b" @click="toB">B</button><button class="n" @click="toNone">N</button><div v-if="mode === 'a'" ref="box">A</div><section v-else-if="mode === 'b'" ref="box">B</section></template>`

    const { doc } = await mountCompiledPage(
      { '/src/pages/index.vue': sfc },
      '/src/pages/index.vue',
      { log },
    )
    await nextTick()
    expect(log).toEqual(['mount:DIV'])
    doc.querySelector('.b')!.click()
    await nextTick()
    expect(log).toEqual(['mount:DIV', 'clean:DIV', 'mount:SECTION'])
    doc.querySelector('.n')!.click()
    await nextTick()
    expect(log).toEqual(['mount:DIV', 'clean:DIV', 'mount:SECTION', 'clean:SECTION'])
  })

  it('4c. syncs reactive dynamic useTemplateRef across keyed and unkeyed v-for updates', async () => {
    const keyedLog: string[] = []
    const unkeyedLog: string[] = []
    const sfc = `<script setup lang="ts">
import { ref, useTemplateRef, watch } from '@vue-static-template/core'
const rows = ref<Array<{ id: number; label: string }>>([])
const count = ref(0)
const rowEl = useTemplateRef<HTMLDivElement>('rowEl')
const itemEl = useTemplateRef<HTMLLIElement>('itemEl')
watch(rowEl, (el) => keyedLog.push(el ? el.textContent + ':' + Boolean(el.parentNode) : 'null'))
watch(itemEl, (el) => unkeyedLog.push(el ? el.textContent + ':' + Boolean(el.parentNode) : 'null'))
function step1() { rows.value = [{ id: 1, label: 'R1' }]; count.value = 1 }
function step2() { rows.value = [{ id: 2, label: 'R2' }]; count.value = 0 }
function step3() { rows.value = [] }
</script><template><button class="s1" @click="step1">1</button><button class="s2" @click="step2">2</button><button class="s3" @click="step3">3</button><div v-for="r in rows" :key="r.id" ref="rowEl">{{ r.label }}</div><ul><li v-for="i in count" ref="itemEl">item-{{ i }}</li></ul></template>`

    const { doc } = await mountCompiledPage(
      { '/src/pages/index.vue': sfc },
      '/src/pages/index.vue',
      { keyedLog, unkeyedLog },
    )
    doc.querySelector('.s1')!.click()
    await nextTick()
    expect(keyedLog).toEqual(['R1:true'])
    expect(unkeyedLog).toEqual(['item-1:true'])
    doc.querySelector('.s2')!.click()
    await nextTick()
    expect(keyedLog).toEqual(['R1:true', 'R2:true'])
    expect(unkeyedLog).toEqual(['item-1:true', 'null'])
    doc.querySelector('.s3')!.click()
    await nextTick()
    expect(keyedLog).toEqual(['R1:true', 'R2:true', 'null'])
  })

  it('4d. preserves 0 B erased getter for dynamic useTemplateRef when signal runtime is not needed', async () => {
    const sfc = `<script setup lang="ts">
import { ref, useTemplateRef } from '@vue-static-template/core'
const open = ref(false)
const fieldEl = useTemplateRef<HTMLInputElement>('fieldEl')
const status = ref('closed')
function toggle() {
  open.value = !open.value
  status.value = fieldEl.value ? 'open:' + fieldEl.value.tagName : 'closed'
}
</script><template><button class="btn" @click="toggle">{{ status }}</button><input v-if="open" ref="fieldEl" /></template>`

    const compiled = await compileSfc(sfc, '/src/ErasedRef.vue', { format: false })
    expect(compiled.usedNpmPackages).toEqual([])
    expect(compiled.js).not.toContain('shallowRef')
    expect(compiled.js).not.toContain('@vue-static-template/core/reactivity')
    expect(compiled.js).toMatch(/\{\s*get value\(\)\s*\{\s*return document\.querySelector/)

    const { doc, npmImports } = await mountCompiledPage({ '/src/pages/index.vue': sfc })
    expect(npmImports).toEqual([])
    doc.querySelector('.btn')!.click()
    expect(doc.querySelector('.btn')!.textContent).toBe('open:INPUT')
    doc.querySelector('.btn')!.click()
    expect(doc.querySelector('.btn')!.textContent).toBe('closed')
  })
})
