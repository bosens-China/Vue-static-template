import { describe, expect, it, vi } from 'vitest'
import { ALLOWED_COMPILE_TIME_SYMBOLS, REACTIVITY_RUNTIME_SYMBOLS } from '../../../src/macros.js'
import {
  createDomBlock,
  hydrateOnVisible,
  reconcileKeyed,
  type ReconcileKeyedState,
  type ReconcileNodeLike,
  type ReconcileRowRecord,
} from '../../../src/runtime/dom/index.js'
import {
  _createScope,
  _onScopeDispose,
  effect,
  nextTick,
  ref,
  watch,
  watchEffect,
} from '../../../src/runtime/reactivity.js'
import { MiniDocument, type MiniNode } from '../../reliability/dom-harness.js'
import { mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

describe('internal effectScope (nested disposal tree)', () => {
  it('auto-stops effect, watch, watchEffect, and _onScopeDispose callbacks on scope.stop()', async () => {
    const count = ref(0)
    const log: string[] = []
    let effectRuns = 0
    let watchEffectRuns = 0
    let watchRuns = 0

    const scope = _createScope()
    expect(scope.active).toBe(true)

    const result = scope.run(() => {
      effect(() => (void count.value, effectRuns++))
      watchEffect(() => (void count.value, watchEffectRuns++))
      watch(count, (v) => (watchRuns++, log.push(`watch:${v}`)), { flush: 'sync' })
      _onScopeDispose(() => log.push('cleanup:1'))
      _onScopeDispose(() => log.push('cleanup:2'))
      return 42
    })

    expect(result).toBe(42)
    expect([effectRuns, watchEffectRuns, watchRuns]).toEqual([1, 1, 0])

    count.value = 1
    await nextTick()
    expect([effectRuns, watchEffectRuns, watchRuns]).toEqual([2, 2, 1])

    scope.stop()
    expect(scope.active).toBe(false)
    expect(log).toEqual(['watch:1', 'cleanup:1', 'cleanup:2'])
    expect(scope.run(() => 99)).toBeUndefined()

    count.value = 2
    await nextTick()
    expect([effectRuns, watchEffectRuns, watchRuns]).toEqual([2, 2, 1])

    // Idempotent second stop
    scope.stop()
    expect(log).toEqual(['watch:1', 'cleanup:1', 'cleanup:2'])
  })

  it('disposes nested parent -> child -> grandchild scopes and respects detached scopes', () => {
    const src = ref(0)
    const log: string[] = []
    let childRuns = 0
    let grandRuns = 0
    let detachedRuns = 0

    const parent = _createScope()
    let child!: ReturnType<typeof _createScope>
    let grand!: ReturnType<typeof _createScope>
    let detached!: ReturnType<typeof _createScope>

    parent.run(() => {
      _onScopeDispose(() => log.push('parent'))
      child = _createScope()
      child.run(() => {
        _onScopeDispose(() => log.push('child'))
        effect(() => (void src.value, childRuns++))
        grand = _createScope()
        grand.run(() => {
          _onScopeDispose(() => log.push('grand'))
          effect(() => (void src.value, grandRuns++))
        })
      })
      detached = _createScope(true)
      detached.run(() => {
        _onScopeDispose(() => log.push('detached'))
        effect(() => (void src.value, detachedRuns++))
      })
    })

    src.value = 1
    expect([childRuns, grandRuns, detachedRuns]).toEqual([2, 2, 2])

    parent.stop()
    expect([parent.active, child.active, grand.active, detached.active]).toEqual([
      false,
      false,
      false,
      true,
    ])
    expect(log).toEqual(['parent', 'child', 'grand'])

    src.value = 2
    expect([childRuns, grandRuns, detachedRuns]).toEqual([2, 2, 3])

    detached.stop()
    src.value = 3
    expect(detachedRuns).toBe(3)
    expect(log).toEqual(['parent', 'child', 'grand', 'detached'])
  })

  it('detaches stopped child cleanly, isolates throwing cleanups, no-ops outside scope, and isolates flushes', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const orphan = vi.fn()
    _onScopeDispose(orphan)
    expect(orphan).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    warnSpy.mockRestore()

    const order: string[] = []
    const parent = _createScope()
    parent.run(() => {
      const earlyChild = _createScope()
      earlyChild.run(() => _onScopeDispose(() => order.push('early')))
      earlyChild.stop()
      expect(order).toEqual(['early'])

      _onScopeDispose(() => {
        order.push('boom')
        throw new Error('dispose-boom')
      })
      _onScopeDispose(() => order.push('after-boom'))
      const survivor = _createScope()
      survivor.run(() => _onScopeDispose(() => order.push('survivor-child')))
    })

    expect(() => parent.stop()).toThrow('dispose-boom')
    expect(order).toEqual(['early', 'boom', 'after-boom', 'survivor-child'])

    // Reactive flush triggered inside a scope must not capture unrelated outer effects
    const triggerRef = ref(0)
    const nestedRef = ref(0)
    let outerCreatedRuns = 0
    let stopInner: (() => void) | undefined
    const stopTop = effect(() => {
      if (triggerRef.value === 1) {
        stopInner = effect(() => (void nestedRef.value, outerCreatedRuns++))
      }
    })
    const transient = _createScope()
    transient.run(() => {
      triggerRef.value = 1
    })
    transient.stop()
    nestedRef.value = 1
    expect(outerCreatedRuns).toBe(2)
    stopInner?.()
    stopTop()

    // Manual stop inside an active scope works cleanly, and internal APIs stay non-public
    const manualRef = ref(0)
    let manualRuns = 0
    const manualScope = _createScope()
    const stopManual = manualScope.run(() => effect(() => (void manualRef.value, manualRuns++)))!
    stopManual()
    manualRef.value = 1
    expect(manualRuns).toBe(1)
    manualScope.stop()

    for (const sym of ['effectScope', '_createScope', '_onScopeDispose']) {
      expect(REACTIVITY_RUNTIME_SYMBOLS.has(sym)).toBe(false)
      expect(ALLOWED_COMPILE_TIME_SYMBOLS.has(sym)).toBe(false)
    }
  })
})

describe('internal DomBlock primitive and multi-element hydrateOnVisible', () => {
  it('supports first/last, moveBefore (skipping no-op moves), remove, dispose, and reconcileKeyed integration', () => {
    const doc = new MiniDocument('<div class="host"><span class="tail">end</span></div>')
    const host = doc.querySelector('.host')!
    const tail = doc.querySelector('.tail')!
    const a = doc.createElement('p')
    const b = doc.createElement('p')
    a.textContent = 'A'
    b.textContent = 'B'

    const empty = createDomBlock<ReconcileNodeLike>([])
    expect([empty.first, empty.last]).toEqual([null, null])

    const stopFn = vi.fn()
    const block = createDomBlock(
      [a as unknown as ReconcileNodeLike, b as unknown as ReconcileNodeLike],
      stopFn,
    )
    expect(block.first).toBe(a)
    expect(block.last).toBe(b)

    const parent = host as unknown as ReconcileNodeLike['parentNode']
    const tailNode = tail as unknown as ReconcileNodeLike
    block.moveBefore(parent, tailNode)
    expect(host.children.map((n: MiniNode) => n.textContent)).toEqual(['A', 'B', 'end'])

    // Moving to same position performs 0 DOM moves
    a.domMoveCount = 0
    b.domMoveCount = 0
    block.moveBefore(parent, tailNode)
    expect([a.domMoveCount, b.domMoveCount]).toEqual([0, 0])

    // Move to end (anchor = null), remove() without stop, then dispose() once
    block.moveBefore(parent, null)
    expect(host.children.map((n: MiniNode) => n.textContent)).toEqual(['end', 'A', 'B'])
    block.remove()
    expect(host.children.map((n: MiniNode) => n.textContent)).toEqual(['end'])
    expect(stopFn).not.toHaveBeenCalled()
    block.moveBefore(parent, null)
    block.dispose()
    block.dispose()
    expect(stopFn).toHaveBeenCalledTimes(1)
    expect(host.children.map((n: MiniNode) => n.textContent)).toEqual(['end'])

    // reconcileKeyed uses row.block.dispose() when removing rows
    const listDoc = new MiniDocument('<ul class="list"></ul>')
    const ul = listDoc.querySelector('.list')!
    const state: ReconcileKeyedState<string, number> = { hydrated: true, map: new Map() }
    const disposedKeys: string[] = []
    const sync = (keys: string[]) =>
      reconcileKeyed(
        ul as unknown as ReconcileNodeLike,
        state,
        keys.map((k, i) => [k, i, i] as const),
        (k) => k,
        (k): ReconcileRowRecord<string, number> => {
          const li = listDoc.createElement('li')
          li.textContent = k
          const nodes = [li as unknown as ReconcileNodeLike]
          return {
            nodes,
            block: createDomBlock(nodes, () => disposedKeys.push(k)),
            update() {},
          }
        },
        null,
        1,
        false,
      )
    sync(['a', 'b', 'c'])
    sync(['a', 'c'])
    expect(disposedKeys).toEqual(['b'])
    expect(ul.children.map((n: MiniNode) => n.textContent)).toEqual(['a', 'c'])
  })

  it('observes all elements in multi-root hydrateOnVisible and disconnects on first intersection', async () => {
    let ioCallback: ((entries: ReadonlyArray<{ isIntersecting: boolean }>) => void) | undefined
    const observed: unknown[] = []
    let disconnected = false
    const prevIO = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver
    class MockIO {
      constructor(cb: (entries: ReadonlyArray<{ isIntersecting: boolean }>) => void) {
        ioCallback = cb
      }
      observe(target: unknown) {
        observed.push(target)
      }
      disconnect() {
        disconnected = true
      }
    }
    ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = MockIO

    try {
      const emptyLoad = vi.fn(() => Promise.resolve({}))
      hydrateOnVisible([], emptyLoad, () => {})
      expect(observed).toEqual([])
      expect(emptyLoad).not.toHaveBeenCalled()

      const els = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as const
      const initSpy = vi.fn()
      const loadSpy = vi.fn(() => Promise.resolve({ ok: true }))
      hydrateOnVisible(els, loadSpy, initSpy, { rootMargin: '20px' })
      expect(observed).toEqual([...els])
      expect(loadSpy).not.toHaveBeenCalled()

      ioCallback!([{ isIntersecting: false }, { isIntersecting: true }, { isIntersecting: true }])
      expect(disconnected).toBe(true)
      expect(loadSpy).toHaveBeenCalledTimes(1)
      await Promise.resolve()
      await Promise.resolve()
      expect(initSpy).toHaveBeenCalledTimes(1)
      expect(initSpy).toHaveBeenCalledWith({ ok: true }, els)
    } finally {
      ;(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = prevIO
    }
  })
})

describe('dynamic v-if & keyed v-for signal-mode scope disposal (zero leak)', () => {
  it('disposes dynamic v-if branch effects and nested keyed v-for rows on branch switch', async () => {
    const { doc, js } = await mountCompiledSfc(
      `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const show = ref(true)
const label = ref('A')
const items = ref([{ id: 1, text: 'one' }, { id: 2, text: 'two' }])
watchEffect(() => { void show.value })
function toggle() { show.value = !show.value }
function bump() {
  label.value += '!'
  items.value[0].text += '+'
}
</script>
<template>
  <button class="toggle" @click="toggle">toggle</button>
  <button class="bump" @click="bump">bump</button>
  <section>
    <div v-if="show" class="branch-a">
      <span class="lbl">{{ label }}</span>
      <ul><li v-for="item in items" :key="item.id" class="row">{{ item.text }}</li></ul>
    </div>
    <p v-else class="branch-b">off</p>
  </section>
</template>`,
      '/src/ScopedIf.vue',
    )

    expect(js).toContain('_createScope')
    const detachedSpan = doc.querySelector('.lbl')!
    const detachedRow = doc.querySelector('.row')!
    expect(detachedSpan.textContent).toBe('A')
    expect(detachedRow.textContent).toBe('one')

    // Switch branch off -> disposes branch scope & nested keyed row scopes
    doc.querySelector('.toggle')!.click()
    expect(doc.querySelector('.branch-b')?.textContent).toBe('off')

    detachedSpan.textWriteCount = 0
    detachedRow.textWriteCount = 0
    doc.querySelector('.bump')!.click()
    expect(detachedSpan.textWriteCount).toBe(0)
    expect(detachedRow.textWriteCount).toBe(0)
    expect(detachedSpan.textContent).toBe('A')
    expect(detachedRow.textContent).toBe('one')

    // Switch back on -> fresh branch renders latest state
    doc.querySelector('.toggle')!.click()
    expect(doc.querySelector('.lbl')?.textContent).toBe('A!')
    expect(doc.querySelector('.row')?.textContent).toBe('one+')
  })

  it('disposes removed keyed v-for row scopes so detached row nodes never update again', async () => {
    const { doc, js } = await mountCompiledSfc(
      `<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
const suffix = ref('0')
const rows = ref([{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }])
watchEffect(() => { void rows.value.length })
function removeFirst() { rows.value = rows.value.slice(1) }
function tick() { suffix.value = String(Number(suffix.value) + 1) }
</script>
<template>
  <button class="rm" @click="removeFirst">rm</button>
  <button class="tick" @click="tick">tick</button>
  <ul>
    <li v-for="row in rows" :key="row.id" class="item">{{ row.name }}-{{ suffix }}</li>
  </ul>
</template>`,
      '/src/ScopedKeyedFor.vue',
    )

    expect(js).toContain('_createScope')
    const [firstLi, secondLi] = doc.querySelectorAll('.item')
    expect(firstLi?.textContent).toBe('Alpha-0')
    expect(secondLi?.textContent).toBe('Beta-0')

    // Remove first row -> its scope stops
    doc.querySelector('.rm')!.click()
    expect(doc.querySelectorAll('.item')).toHaveLength(1)

    firstLi!.textWriteCount = 0
    secondLi!.textWriteCount = 0
    doc.querySelector('.tick')!.click()

    // Removed row received 0 updates; surviving row updated cleanly
    expect(firstLi!.textWriteCount).toBe(0)
    expect(firstLi!.textContent).toBe('Alpha-0')
    expect(secondLi!.textWriteCount).toBe(1)
    expect(secondLi!.textContent).toBe('Beta-1')
  })
})
