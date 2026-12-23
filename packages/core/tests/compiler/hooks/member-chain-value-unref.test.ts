import { describe, expect, it } from 'vitest'
import { compilePage } from '../../../src/index.js'
import * as domRuntime from '../../../src/runtime/dom/index.js'
import * as reactivityRuntime from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument } from '../../reliability/dom-harness.js'

const { ref, shallowRef } = reactivityRuntime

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
  const stripped = js.replace(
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
  const keys = Object.keys(imported)
  const fn = new Function('document', ...keys, stripped) as (...args: unknown[]) => void
  fn(doc, ...keys.map((k) => imported[k]))
  return doc
}

describe('composable member-chain explicit .value unwrapping', () => {
  it('does not double-unref explicit .value on non-destructured composable objects (useAsyncAction pattern)', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useAsyncAction } from '../composables/useAsyncAction'

const query = ref('vue')
const search = useAsyncAction()

function runOk() {
  search.execute(query.value)
}
function runFail() {
  search.fail('boom')
}
function runReset() {
  search.reset()
}
</script>
<template>
  <div>
    <p class="pending">{{ search.pending.value }}</p>
    <p class="data">{{ search.data.value ? search.data.value.query + ':' + search.data.value.items.join(',') : 'none' }}</p>
    <p class="opt">{{ search.data.value?.items?.[0] ?? 'empty' }}</p>
    <p class="err">{{ search.error.value instanceof Error ? search.error.value.message : 'none' }}</p>
    <p class="fn-out">{{ search.formatter.value(query) }}</p>
    <button class="ok" @click="runOk">ok</button>
    <button class="fail" @click="runFail">fail</button>
    <button class="reset" @click="runReset">reset</button>
    <button class="direct" @click="search.execute('direct')">direct</button>
  </div>
</template>`

    const resolver = createMemoryResolver({
      '/src/composables/useAsyncAction.ts': 'export function useAsyncAction() {}',
      '/src/pages/index.vue': sfc,
    })
    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = page.scripts[0]!.code

    // Must never double-unwrap `.data` before reading `.value`
    expect(js).not.toContain('unref(unref(search).data).value')
    expect(js).not.toContain('unref(unref(search).pending).value')
    expect(js).toContain('unref(search).data.value')
    expect(js).toContain('unref(search).pending.value')
    expect(js).toContain('unref(search).formatter.value(unref(query))')

    const data = ref<{ query: string; items: string[] } | undefined>(undefined)
    const pending = ref(false)
    const error = ref<Error | null>(null)
    const formatter = ref((s: string) => `[${s}]`)

    const doc = runCompiledModule(page.html, js, {
      'composables/use-async-action.js': {
        useAsyncAction: () => ({
          data,
          pending,
          error,
          formatter,
          execute(q: string) {
            pending.value = true
            error.value = null
            data.value = { query: q, items: ['a', 'b'] }
            pending.value = false
          },
          fail(msg: string) {
            data.value = undefined
            error.value = new Error(msg)
          },
          reset() {
            data.value = undefined
            error.value = null
            pending.value = false
          },
        }),
      },
    })

    expect(doc.querySelector('.pending')!.textContent).toBe('false')
    expect(doc.querySelector('.data')!.textContent).toBe('none')
    expect(doc.querySelector('.opt')!.textContent).toBe('empty')
    expect(doc.querySelector('.err')!.textContent).toBe('none')
    expect(doc.querySelector('.fn-out')!.textContent).toBe('[vue]')

    doc.querySelector('.ok')!.click()
    expect(doc.querySelector('.data')!.textContent).toBe('vue:a,b')
    expect(doc.querySelector('.opt')!.textContent).toBe('a')

    doc.querySelector('.direct')!.click()
    expect(doc.querySelector('.data')!.textContent).toBe('direct:a,b')

    doc.querySelector('.fail')!.click()
    expect(doc.querySelector('.data')!.textContent).toBe('none')
    expect(doc.querySelector('.err')!.textContent).toBe('boom')

    doc.querySelector('.reset')!.click()
    expect(doc.querySelector('.err')!.textContent).toBe('none')
  })

  it('handles nested .value, optional ?.value, tuple [0].value, plain ref({ a: { b } }), and top-level Ref<{ value }>', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { useNested, usePair, useSelected } from '../composables/extras'

const plain = ref({ a: { b: 1 } })
const nested = useNested()
const pair = usePair()
const selected = useSelected()

function bump() {
  plain.value.a.b = 2
  nested.deep.box.value = { title: 'updated' }
  nested.opt.value = { label: ref('live') }
  pair[0].value = 'SECOND'
  selected.value = { label: 'Opt B', value: 'b' }
}
</script>
<template>
  <div>
    <p class="plain">{{ plain.a.b }}</p>
    <p class="nested">{{ nested.deep.box.value?.title ?? 'nil' }}|{{ nested.opt.value?.label.value ?? 'no-opt' }}|{{ nested.maybe?.value ?? 'no-maybe' }}</p>
    <p class="tuple">{{ pair[0].value }}|{{ pair[0] }}</p>
    <p class="sel">{{ selected.label }}:{{ selected.value }}</p>
    <button class="bump" @click="bump">bump</button>
  </div>
</template>`

    const resolver = createMemoryResolver({
      '/src/composables/extras.ts':
        'export function useNested() {} export function usePair() {} export function useSelected() {}',
      '/src/pages/index.vue': sfc,
    })
    const page = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const js = page.scripts[0]!.code

    const box = ref<{ title: string } | undefined>(undefined)
    const opt = shallowRef<{ label: ReturnType<typeof ref<string>> } | null>(null)
    const first = ref('FIRST')
    const selected = ref({ label: 'Opt A', value: 'a' })

    const doc = runCompiledModule(page.html, js, {
      'composables/extras.js': {
        useNested: () => ({
          deep: { box },
          opt,
          maybe: undefined as ReturnType<typeof ref<string>> | undefined,
        }),
        usePair: () => [first],
        useSelected: () => selected,
      },
    })

    expect(doc.querySelector('.plain')!.textContent).toBe('1')
    expect(doc.querySelector('.nested')!.textContent).toBe('nil|no-opt|no-maybe')
    expect(doc.querySelector('.tuple')!.textContent).toBe('FIRST|FIRST')
    expect(doc.querySelector('.sel')!.textContent).toBe('Opt A:a')

    doc.querySelector('.bump')!.click()
    expect(doc.querySelector('.plain')!.textContent).toBe('2')
    expect(doc.querySelector('.nested')!.textContent).toBe('updated|live|no-maybe')
    expect(doc.querySelector('.tuple')!.textContent).toBe('SECOND|SECOND')
    expect(doc.querySelector('.sel')!.textContent).toBe('Opt B:b')
  })
})
