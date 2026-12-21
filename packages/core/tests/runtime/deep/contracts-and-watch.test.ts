import { describe, expect, it, vi } from 'vitest'
import {
  computed,
  effect,
  nextTick,
  ref,
  watch,
  watchEffect,
} from '../../../src/runtime/reactivity.js'

describe('deep reactivity: watch boundaries, stop cleanup, error recovery, and loop guards', () => {
  it('keeps watch(ref, cb) focused on whole-value replacement while getter/effect/computed track deep mutations', async () => {
    const state = ref({
      profile: { age: 20 },
      tags: ['vue'],
      scores: new Map([['math', 90]]),
    })

    const wholeWatch = vi.fn()
    const ageWatch = vi.fn()
    const multiWatch = vi.fn()

    const stopWhole = watch(state, (next, prev) => {
      wholeWatch(next.profile.age, prev?.profile.age)
    })
    const stopAge = watch(
      () => state.value.profile.age,
      (next, prev) => ageWatch(next, prev),
    )
    const stopMulti = watch(
      [state, () => state.value.tags.length, () => state.value.scores.get('math')] as const,
      ([, len, math], prev) => {
        multiWatch(`${len}:${math}`, prev ? `${prev[1]}:${prev[2]}` : undefined)
      },
    )

    // Deep mutations must NOT fire watch(state, cb), while firing targeted getter watchers
    state.value.profile.age++
    state.value.tags.push('static')
    state.value.scores.set('math', 95)
    await nextTick()

    expect(wholeWatch).not.toHaveBeenCalled()
    expect(ageWatch).toHaveBeenCalledTimes(1)
    expect(ageWatch).toHaveBeenCalledWith(21, 20)
    expect(multiWatch).toHaveBeenCalledTimes(1)
    expect(multiWatch).toHaveBeenLastCalledWith('2:95', '1:90')

    // Whole .value replacement fires watch(state, cb)
    state.value = {
      profile: { age: 30 },
      tags: ['ssg'],
      scores: new Map([['math', 100]]),
    }
    await nextTick()
    expect(wholeWatch).toHaveBeenCalledTimes(1)
    expect(wholeWatch).toHaveBeenCalledWith(30, 21)
    expect(ageWatch).toHaveBeenCalledTimes(2)
    expect(ageWatch).toHaveBeenLastCalledWith(30, 21)

    stopWhole()
    stopAge()
    stopMulti()
  })

  it('releases all deep object, array, Map, and Set subscriptions when stop() is invoked', () => {
    const data = ref({
      nested: { count: 0 },
      items: [{ title: 'a' }],
      map: new Map([['k', { v: 1 }]]),
      set: new Set([{ flag: false }]),
    })

    const effectSpy = vi.fn()
    const watchSpy = vi.fn()
    const cleanupSpy = vi.fn()

    const stopEffect = effect(() => {
      effectSpy(
        data.value.nested.count,
        data.value.items[0]?.title,
        data.value.map.get('k')?.v,
        [...data.value.set][0]?.flag,
      )
    })

    const stopWatchEffect = watchEffect((onCleanup) => {
      void data.value.nested.count
      void data.value.items.length
      void data.value.map.size
      void data.value.set.size
      onCleanup(cleanupSpy)
    })

    const stopWatch = watch(() => data.value.nested.count, watchSpy)

    expect(effectSpy).toHaveBeenCalledTimes(1)
    expect(cleanupSpy).toHaveBeenCalledTimes(0)

    stopEffect()
    stopWatchEffect()
    stopWatch()

    expect(cleanupSpy).toHaveBeenCalledTimes(1)

    // Mutating every deep and shallow source after stop() triggers nothing
    data.value.nested.count = 42
    data.value.items[0]!.title = 'b'
    data.value.items.push({ title: 'c' })
    data.value.map.get('k')!.v = 99
    data.value.map.set('k2', { v: 2 })
    for (const entry of data.value.set) entry.flag = true
    data.value.set.add({ flag: false })
    data.value = {
      nested: { count: 100 },
      items: [],
      map: new Map(),
      set: new Set(),
    }

    expect(effectSpy).toHaveBeenCalledTimes(1)
    expect(watchSpy).not.toHaveBeenCalled()
    expect(cleanupSpy).toHaveBeenCalledTimes(1)
  })

  it('preserves 2-level computed error recovery, subscriber throw resilience, and 100-iteration flush guard on deep state', () => {
    // 1. 2-level computed throw and recovery driven by deep property + Map mutations
    const store = ref({
      factors: new Map<string, { divisor: number }>([['main', { divisor: 2 }]]),
    })
    const ratio = computed(() => {
      const d = store.value.factors.get('main')!.divisor
      if (d === 0) throw new Error('deep-zero')
      return 20 / d
    })
    const label = computed(() => `ratio=${ratio.value}`)

    const seen: string[] = []
    const stopComputed = effect(() => {
      try {
        seen.push(label.value)
      } catch (err) {
        seen.push(`err:${(err as Error).message}`)
      }
    })

    expect(seen).toEqual(['ratio=10'])
    store.value.factors.get('main')!.divisor = 0
    expect(seen).toEqual(['ratio=10', 'err:deep-zero'])

    // Recover back to exact pre-error cached value (10), then new value (4)
    store.value.factors.get('main')!.divisor = 2
    expect(seen).toEqual(['ratio=10', 'err:deep-zero', 'ratio=10'])
    store.value.factors.get('main')!.divisor = 5
    expect(seen).toEqual(['ratio=10', 'err:deep-zero', 'ratio=10', 'ratio=4'])
    stopComputed()

    // 2. Sibling subscriber survives when another deep subscriber throws
    const box = ref({ step: 0 })
    const survivor: number[] = []
    const stopBoom = effect(() => {
      if (box.value.step === 1) throw new Error('deep-sub-boom')
    })
    const stopSurvivor = effect(() => {
      survivor.push(box.value.step)
    })

    expect(() => {
      box.value.step = 1
    }).toThrow('deep-sub-boom')
    expect(survivor).toEqual([0, 1])

    box.value.step = 2
    expect(survivor).toEqual([0, 1, 2])
    stopBoom()
    stopSurvivor()

    // 3. MAX_FLUSH_ITERATIONS = 100 caps runaway deep-mutation watcher cycles and leaves queue healthy
    const loopState = ref({ n: 0 })
    const stopRunaway = watch(
      () => loopState.value.n,
      (n) => {
        loopState.value.n = n + 1
      },
      { flush: 'sync' },
    )
    expect(() => {
      loopState.value.n = 1
    }).toThrow(/Maximum reactive flush iterations \(100\) exceeded/)
    stopRunaway()

    // Subsequent independent deep reactivity works normally
    const healthy = ref({ list: ['ok'] })
    const check: string[] = []
    const stopHealthy = effect(() => check.push(healthy.value.list.join(',')))
    healthy.value.list.push('ready')
    stopHealthy()
    expect(check).toEqual(['ok', 'ok,ready'])
  })

  it('supports external composable pattern with isolated multi-instance deep reactive state', () => {
    function useQuoteTable(taxRate: number) {
      const state = ref({
        discount: 0,
        rows: [{ id: 1, price: 100, qty: 1 }],
      })
      const subtotal = computed(() => state.value.rows.reduce((sum, r) => sum + r.price * r.qty, 0))
      const finalTotal = computed(() =>
        Math.round((subtotal.value - state.value.discount) * (1 + taxRate)),
      )
      return { state, subtotal, finalTotal }
    }

    const q1 = useQuoteTable(0.1)
    const q2 = useQuoteTable(0.2)
    const log1: number[] = []
    const log2: number[] = []
    const s1 = effect(() => log1.push(q1.finalTotal.value))
    const s2 = effect(() => log2.push(q2.finalTotal.value))

    expect(log1).toEqual([110])
    expect(log2).toEqual([120])

    q1.state.value.rows[0]!.qty = 2
    q1.state.value.discount = 50
    expect(log1).toEqual([110, 220, 165])
    expect(log2).toEqual([120])

    q2.state.value.rows.push({ id: 2, price: 50, qty: 1 })
    expect(log1).toEqual([110, 220, 165])
    expect(log2).toEqual([120, 180])

    s1()
    s2()
  })
})
