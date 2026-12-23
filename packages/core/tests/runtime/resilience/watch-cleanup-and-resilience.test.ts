import { describe, expect, it, vi } from 'vitest'
import { compilePageBrowser, compileSfcBrowser } from '../../../src/browser.js'
import { compilePage, compileSfc, inspectSfcReactivity } from '../../../src/index.js'
import {
  reconcileKeyed,
  safeMount,
  type ReconcileKeyedState,
  type ReconcileNodeLike,
  type ReconcileRowRecord,
} from '../../../src/runtime/dom/index.js'
import {
  batch,
  computed,
  effect,
  nextTick,
  onWatcherCleanup,
  ref,
  watch,
  watchEffect,
} from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument, type MiniNode } from '../../reliability/dom-harness.js'
import { mountCompiledPage, mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

async function withMockedErrorHooks<T>(
  fn: (spies: { errorSpy: ReturnType<typeof vi.spyOn>; reportSpy: ReturnType<typeof vi.fn> }) => T,
): Promise<Awaited<T>> {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const reportSpy = vi.fn()
  const prevReport = (globalThis as { reportError?: unknown }).reportError
  ;(globalThis as { reportError?: unknown }).reportError = reportSpy
  try {
    return await fn({ errorSpy, reportSpy })
  } finally {
    errorSpy.mockRestore()
    ;(globalThis as { reportError?: unknown }).reportError = prevReport
  }
}

describe('onWatcherCleanup & multi-cleanup watcher callbacks', () => {
  it('runs multiple onCleanup and onWatcherCleanup callbacks in order across re-runs and stop', async () => {
    const count = ref(0)
    const log: string[] = []
    const stopEff = watchEffect((onCleanup) => {
      const cur = count.value
      onCleanup(() => log.push(`eff:a:${cur}`))
      onWatcherCleanup(() => log.push(`eff:b:${cur}`))
      onCleanup(() => log.push(`eff:c:${cur}`))
    })
    const stopWatch = watch(count, (val, _old, onCleanup) => {
      onWatcherCleanup(() => log.push(`w:1:${val}`))
      onCleanup(() => log.push(`w:2:${val}`))
      onWatcherCleanup(() => log.push(`w:3:${val}`))
    })

    count.value = 1
    await nextTick()
    expect(log).toEqual(['eff:a:0', 'eff:b:0', 'eff:c:0'])
    count.value = 2
    await nextTick()
    expect(log.slice(3)).toEqual(['eff:a:1', 'eff:b:1', 'eff:c:1', 'w:1:1', 'w:2:1', 'w:3:1'])
    stopEff()
    stopWatch()
    expect(log.slice(-6)).toEqual(['eff:a:2', 'eff:b:2', 'eff:c:2', 'w:1:2', 'w:2:2', 'w:3:2'])
  })

  it('restores outer cleanup across nested watchers, isolates throwing cleanups, and honors failSilently', () => {
    const log: string[] = []
    let stopInner: (() => void) | undefined
    const stopOuter = watchEffect(() => {
      onWatcherCleanup(() => log.push('outer:1'))
      stopInner = watchEffect(() => onWatcherCleanup(() => log.push('inner:1')))
      onWatcherCleanup(() => log.push('outer:2'))
    })
    stopInner?.()
    stopOuter()
    expect(log).toEqual(['inner:1', 'outer:1', 'outer:2'])

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      onWatcherCleanup(() => log.push('orphan'))
      onWatcherCleanup(() => log.push('silent'), true)
      expect(warnSpy).toHaveBeenCalledTimes(1)
    } finally {
      warnSpy.mockRestore()
    }

    const order: string[] = []
    const stopThrow = watchEffect((onCleanup) => {
      onCleanup(() => {
        order.push('first')
        throw new Error('boom-cleanup')
      })
      onWatcherCleanup(() => order.push('second'))
    })
    expect(() => stopThrow()).toThrow('boom-cleanup')
    expect(order).toEqual(['first', 'second'])
  })

  it('detects onWatcherCleanup in reactivity reports and Node/Browser codegen', async () => {
    const sfc = `<script setup lang="ts">
import { onWatcherCleanup, ref, watchEffect } from 'vite-plugin-vue-static'
const id = ref(1)
watchEffect(() => {
  const cur = id.value
  onWatcherCleanup(() => { console.log(cur) })
})
</script><template><span>{{ id }}</span></template>`

    const report = inspectSfcReactivity(sfc, { filename: 'CleanupDemo.vue' })
    expect(report.mode).toBe('runtime')
    expect(report.reasons.some((r) => r.identifier === 'onWatcherCleanup')).toBe(true)
    for (const run of [compileSfc, compileSfcBrowser]) {
      const res = await run(sfc, '/virtual/CleanupDemo.vue', { format: false })
      expect(res.js).toContain('onWatcherCleanup')
      expect(res.usedNpmPackages).toContain('@vue-static-template/core/reactivity')
    }
  })
})

describe('Map / Set / Array derived computed stability', () => {
  it('avoids redundant Map, Set, and Array computed recomputations and downstream effect flushes', () => {
    const mapRef = ref(
      new Map<string, number>([
        ['a', 1],
        ['b', 2],
      ]),
    )
    let hasAComputes = 0
    let mapSizeComputes = 0
    let sumRuns = 0
    const hasA = computed(() => (hasAComputes++, mapRef.value.has('a')))
    const mapSize = computed(() => (mapSizeComputes++, mapRef.value.size))
    const sum = computed(() => [...mapRef.value.values()].reduce((acc, v) => acc + v, 0))
    const stopMap = effect(() => (void sum.value, sumRuns++))
    const mapState = () => [hasA.value, mapSize.value, hasAComputes, mapSizeComputes, sumRuns]

    expect(mapState()).toEqual([true, 2, 1, 1, 1])
    mapRef.value.set('b', 2)
    expect(mapState()).toEqual([true, 2, 1, 1, 1])
    batch(() => (mapRef.value.set('a', 2), mapRef.value.set('b', 1)))
    expect([sum.value, sumRuns]).toEqual([3, 1])
    stopMap()

    const setRef = ref(new Set<number>([1, 2]))
    let hasOneComputes = 0
    let setSizeRuns = 0
    const hasOne = computed(() => (hasOneComputes++, setRef.value.has(1)))
    const setSize = computed(() => setRef.value.size)
    const stopSet = effect(() => (void setSize.value, setSizeRuns++))
    expect(hasOne.value).toBe(true)
    setRef.value.add(1)
    setRef.value.add(3)
    expect([hasOne.value, hasOneComputes, setSizeRuns]).toEqual([true, 1, 2])
    stopSet()

    const arrRef = ref([1, 2, 3])
    let lenComputes = 0
    let evenRuns = 0
    const len = computed(() => (lenComputes++, arrRef.value.length))
    const evenCount = computed(() => arrRef.value.filter((n) => n % 2 === 0).length)
    const stopArr = effect(() => (void evenCount.value, evenRuns++))
    expect(len.value).toBe(3)
    arrRef.value[0] = 5
    expect([len.value, lenComputes]).toEqual([3, 1])
    arrRef.value.push(7)
    expect([evenCount.value, evenRuns]).toEqual([1, 1])
    stopArr()
  })
})

describe('safeMount isolation and sibling childInits codegen', () => {
  it('catches errors, logs component name, invokes global reportError, and returns undefined', async () => {
    const err = new Error('widget-crash')
    await withMockedErrorHooks(({ errorSpy, reportSpy }) => {
      expect(safeMount('Healthy', () => 42)).toBe(42)
      expect(
        safeMount('BrokenWidget', () => {
          throw err
        }),
      ).toBeUndefined()
      expect(errorSpy).toHaveBeenCalledWith(
        '[vue-static] Failed to initialize <BrokenWidget>:',
        err,
      )
      expect(reportSpy).toHaveBeenCalledWith(err)
    })
  })

  it('keeps 1 child direct and wraps >= 2 sibling childInits with safeMount for fault isolation', async () => {
    const counterSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script><template><button class="live" @click="inc">{{ n }}</button></template>`

    const singleRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Solo.vue': counterSfc,
        '/src/pages/index.vue': `<script setup lang="ts">import Solo from '../components/Solo.vue'</script><template><main><Solo /></main></template>`,
      }),
      format: false,
    })
    const singleJs = singleRes.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code
    expect(singleJs).not.toContain('safeMount')
    expect(singleRes.npmImports).not.toContain('@vue-static-template/core/dom')

    const siblingFiles = {
      '/src/components/CrashWidget.vue': `<script setup lang="ts">const flag = true; if (flag) throw new Error('init-boom')</script><template><div class="crash">crash</div></template>`,
      '/src/components/LiveCounter.vue': counterSfc,
      '/src/pages/index.vue': `<script setup lang="ts">
import CrashWidget from '../components/CrashWidget.vue'
import LiveCounter from '../components/LiveCounter.vue'
</script><template><main><CrashWidget /><LiveCounter /></main></template>`,
    }
    const browserRes = await compilePageBrowser({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver(siblingFiles),
      format: false,
    })
    const browserJs = browserRes.scripts.find(
      (s) => s.fileName === 'assets/js/pages/index.js',
    )?.code
    expect(browserJs).toContain("safeMount('CrashWidget', () => initCrashWidget(")
    expect(browserJs).toContain("safeMount('LiveCounter', () => initLiveCounter(")

    await withMockedErrorHooks(async ({ errorSpy, reportSpy }) => {
      const { doc, js } = await mountCompiledPage(siblingFiles)
      expect(js).toContain("safeMount('CrashWidget'")
      expect([errorSpy.mock.calls.length, reportSpy.mock.calls.length]).toEqual([1, 1])
      const btn = doc.querySelector('.live')!
      expect(btn.textContent).toBe('0')
      btn.click()
      expect(btn.textContent).toBe('1')
    })
  })
})

describe('reconcileKeyed head/tail fast-path, focus preservation, and multi-root anchors', () => {
  it('fast-paths identical keys, pure insert/remove, and common head/tail middle reorder with focus & caret preserved', () => {
    const doc = new MiniDocument('<ul class="list"></ul>')
    const ul = doc.querySelector('.list')!
    type Item = { id: string; label: string }
    const state: ReconcileKeyedState<Item, number> = { hydrated: true, map: new Map() }
    const run = (spec: string) =>
      reconcileKeyed(
        ul as unknown as ReconcileNodeLike,
        state,
        spec.split(',').map((p, i) => {
          const [id, label] = p.split(':')
          return [{ id: id!, label: label! }, i, i] as const
        }),
        (v) => v.id,
        (item): ReconcileRowRecord<Item, number> => {
          const li = doc.createElement('li')
          const input = doc.createElement('input')
          input.value = item.label
          li.appendChild(input)
          return {
            nodes: [li as unknown as ReconcileNodeLike],
            update: (next) => {
              if (input.value !== next.label) input.value = next.label
            },
          }
        },
        null,
        1,
        false,
      )

    run('a:A,b:B,c:C,d:D')
    const [liA, liB, liC, liD] = ul.children
    const inputA = liA!.children[0]!
    const inputC = liC!.children[0]!
    const reset = () => ul.children.forEach((li) => (li.domMoveCount = 0))

    const moves = () => [liA!.domMoveCount, liB!.domMoveCount, liC!.domMoveCount, liD!.domMoveCount]
    reset()
    inputA.focus()
    inputA.setSelectionRange(0, 1)
    run('a:A,b:B2,c:C2,d:D2')
    expect(moves()).toEqual([0, 0, 0, 0])
    expect(doc.activeElement).toBe(inputA)
    expect([inputA.selectionStart, inputA.selectionEnd]).toEqual([0, 1])

    reset()
    run('a:A,b:B2,x:X,c:C2,d:D2')
    expect(ul.children.map((n) => n.children[0]!.value)).toEqual(['A', 'B2', 'X', 'C2', 'D2'])
    expect(moves()).toEqual([0, 0, 0, 0])

    reset()
    run('a:A,b:B2,c:C2,d:D2')
    expect(ul.children).toEqual([liA, liB, liC, liD])
    expect(moves()).toEqual([0, 0, 0, 0])

    reset()
    inputC.focus()
    inputC.setSelectionRange(0, 2)
    run('a:A,c:C2,b:B2,d:D2')
    expect(ul.children).toEqual([liA, liC, liB, liD])
    expect([liA!.domMoveCount, liD!.domMoveCount]).toEqual([0, 0])
    expect(doc.activeElement).toBe(inputC)
    expect([inputC.selectionStart, inputC.selectionEnd]).toEqual([0, 2])
  })

  it('preserves multi-root template anchor order across fast-path insert, remove, and middle reorder', () => {
    const doc = new MiniDocument(
      '<div><template data-list="x"></template><footer>end</footer></div>',
    )
    const div = doc.querySelector('div')!
    const anchor = div.children[0]!
    const state: ReconcileKeyedState<string, number> = { hydrated: true, map: new Map() }
    const run = (keys: string[]) =>
      reconcileKeyed(
        anchor as unknown as ReconcileNodeLike,
        state,
        keys.map((v, i) => [v, i, i] as const),
        (v) => v,
        (k) => {
          const [dt, dd] = [doc.createElement('dt'), doc.createElement('dd')]
          dt.textContent = `dt:${k}`
          dd.textContent = `dd:${k}`
          return { nodes: [dt, dd] as unknown as ReconcileNodeLike[], update() {} }
        },
        null,
        2,
        false,
      )
    const texts = () => div.children.slice(1).map((c: MiniNode) => c.textContent)

    run(['a', 'b', 'c'])
    expect(texts()).toEqual(['dt:a', 'dd:a', 'dt:b', 'dd:b', 'dt:c', 'dd:c', 'end'])
    run(['a', 'x', 'b', 'c'])
    expect(texts()).toEqual(['dt:a', 'dd:a', 'dt:x', 'dd:x', 'dt:b', 'dd:b', 'dt:c', 'dd:c', 'end'])
    run(['a', 'c', 'b'])
    expect(texts()).toEqual(['dt:a', 'dd:a', 'dt:c', 'dd:c', 'dt:b', 'dd:b', 'end'])
    expect(((anchor as unknown as ReconcileNodeLike).__vn ?? []).length).toBe(6)
  })
})

describe('implicit event batching in signal mode vs untouched 0 B erased mode', () => {
  it('coalesces multiple synchronous ref writes in a signal-mode click handler into 1 DOM flush', async () => {
    const { doc, js } = await mountCompiledSfc(
      `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const first = ref('Ada')
const last = ref('Lovelace')
const dummy = ref({ n: 0 })
watchEffect(() => { void dummy.value.n })
function swapBoth() {
  first.value = 'Grace'
  last.value = 'Hopper'
}
</script>
<template>
  <button class="go" @click="swapBoth">Go</button>
  <span class="full">{{ first + ' ' + last }}</span>
</template>`,
      '/src/BatchDemo.vue',
    )
    expect(js).toContain('batch(')
    const span = doc.querySelector('.full')!
    span.textWriteCount = 0
    doc.querySelector('.go')!.click()
    expect(span.textContent).toBe('Grace Hopper')
    expect(span.textWriteCount).toBe(1)

    const erased = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script><template><button @click="inc">{{ count }}</button></template>`,
      '/src/ErasedOnly.vue',
      { format: false },
    )
    expect(erased.js).not.toContain('batch')
    expect(erased.usedNpmPackages).toEqual([])
  })

  it('recovers batch depth via try/finally when a batched callback throws', () => {
    const a = ref(0)
    let runs = 0
    const stop = effect(() => (void a.value, runs++))
    const throwInBatch = () => {
      a.value = 1
      throw new Error('batch-err')
    }
    expect(() => batch(throwInBatch)).toThrow('batch-err')
    expect(runs).toBe(2)
    a.value = 2
    expect(runs).toBe(3)
    stop()
  })
})
