import { describe, expect, it, vi } from 'vitest'
import { effect, nextTick, ref, watch, watchEffect } from '../../../src/runtime/reactivity.js'

describe('watch Vue 3.5 semantic alignment: batching, flush, deep, nextTick, and once cleanup', () => {
  it('batches consecutive synchronous writes by default while supporting flush: sync', async () => {
    const count = ref(0)
    const batched: Array<[number, number | undefined]> = []
    const synced: Array<[number, number | undefined]> = []

    const stopBatched = watch(count, (next, prev) => {
      batched.push([next, prev])
    })
    const stopSynced = watch(
      count,
      (next, prev) => {
        synced.push([next, prev])
      },
      { flush: 'sync' },
    )

    count.value++
    count.value++
    count.value++

    expect(batched).toEqual([])
    expect(synced).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
    ])

    await nextTick()
    expect(batched).toEqual([[3, 0]])

    // Mutating away and back to original value in the same turn skips callback
    count.value = 10
    count.value = 3
    await nextTick()
    expect(batched).toEqual([[3, 0]])

    stopBatched()
    stopSynced()
  })

  it('batches default post watchers after synchronous DOM effect() updates and rejects flush: pre', async () => {
    const state = ref(0)
    const log: string[] = []

    const stopEffect = effect(() => {
      log.push(`dom:${state.value}`)
    })
    const stopDefault = watch(state, (v) => {
      log.push(`default:${v}`)
    })
    const stopPost = watch(
      state,
      (v) => {
        log.push(`post:${v}`)
      },
      { flush: 'post' },
    )
    const stopWatchEff = watchEffect(() => {
      log.push(`watchEffect:${state.value}`)
    })

    // watchEffect runs its initial pass synchronously for eager dependency collection
    expect(log).toEqual(['dom:0', 'watchEffect:0'])

    log.length = 0
    state.value = 1
    // DOM effect updates synchronously; default watch and watchEffect re-runs batch as post
    expect(log).toEqual(['dom:1'])

    await nextTick()
    expect(log).toEqual(['dom:1', 'default:1', 'post:1', 'watchEffect:1'])

    expect(() =>
      watch(state, () => {}, {
        flush: 'pre' as never,
      }),
    ).toThrow(/flush: 'pre'/)
    expect(() =>
      watchEffect(() => {}, {
        flush: 'pre' as never,
      }),
    ).toThrow(/flush: 'pre'/)

    stopEffect()
    stopDefault()
    stopPost()
    stopWatchEff()
  })

  it('supports nextTick callback and cascading watcher flushes', async () => {
    const a = ref(0)
    const b = ref(0)
    const seen: string[] = []

    const stop1 = watch(a, (v) => {
      b.value = v * 10
    })
    const stop2 = watch(b, (v) => {
      seen.push(`b:${v}`)
    })

    a.value = 2
    const ret = await nextTick(() => {
      expect(seen).toEqual(['b:20'])
      return 'done'
    })
    expect(ret).toBe('done')

    stop1()
    stop2()
  })

  it('supports deep: true, numeric deep levels, collections, and circular references without cloning', async () => {
    const settings = ref({
      theme: 'dark',
      editor: { fontSize: 16, tabSize: 2 },
      extra: new Map<string, { enabled: boolean }>([['lint', { enabled: true }]]),
      tags: new Set<string>(['vue']),
    })

    const deepAll: Array<[boolean, string]> = []
    const deepOne = vi.fn()
    const deepZero = vi.fn()

    const stopAll = watch(
      settings,
      (next, prev) => {
        deepAll.push([next === prev, next.theme])
      },
      { deep: true },
    )
    const stopOne = watch(settings, deepOne, { deep: 1 })
    const stopZero = watch(settings, deepZero, { deep: 0 })

    // Level 1 property mutation triggers deep: 1 and deep: true, not deep: 0
    settings.value.theme = 'light'
    await nextTick()
    expect(deepAll).toEqual([[true, 'light']])
    expect(deepOne).toHaveBeenCalledTimes(1)
    expect(deepZero).not.toHaveBeenCalled()

    // Level 2 nested mutation triggers deep: true only
    settings.value.editor.fontSize = 18
    await nextTick()
    expect(deepAll).toHaveLength(2)
    expect(deepOne).toHaveBeenCalledTimes(1)

    // Deep Map / Set mutations trigger deep: true
    settings.value.extra.get('lint')!.enabled = false
    await nextTick()
    expect(deepAll).toHaveLength(3)

    settings.value.tags.add('ssg')
    await nextTick()
    expect(deepAll).toHaveLength(4)

    // Circular references do not stack overflow
    interface Node {
      value: number
      self?: Node
    }
    const circular: Node = { value: 1 }
    circular.self = circular
    const circRef = ref(circular)
    const circSpy = vi.fn()
    const stopCirc = watch(circRef, circSpy, { deep: true })
    circRef.value.value = 2
    await nextTick()
    expect(circSpy).toHaveBeenCalledTimes(1)

    stopAll()
    stopOne()
    stopZero()
    stopCirc()
  })

  it('runs onCleanup registered inside once: true callbacks when the single run completes/stops (including immediate, throwing, and manual stop)', async () => {
    const num = ref(0)
    const cleanup1 = vi.fn()
    const stop1 = watch(
      num,
      (_v, _ov, onCleanup) => {
        onCleanup(cleanup1)
      },
      { once: true },
    )

    num.value = 1
    await nextTick()
    expect(cleanup1).toHaveBeenCalledTimes(1)

    // Calling stop again after automatic once cleanup is a no-op
    stop1()
    expect(cleanup1).toHaveBeenCalledTimes(1)

    // once + immediate + onCleanup runs cleanup immediately after the initial run completes
    const cleanup2 = vi.fn()
    const stop2 = watch(
      num,
      (_v, _ov, onCleanup) => {
        onCleanup(cleanup2)
      },
      { once: true, immediate: true },
    )
    expect(cleanup2).toHaveBeenCalledTimes(1)
    num.value = 2
    await nextTick()
    expect(cleanup2).toHaveBeenCalledTimes(1)
    stop2()
    expect(cleanup2).toHaveBeenCalledTimes(1)

    // once + callback throw still disarms watcher and runs cleanup once
    const cleanup3 = vi.fn()
    const calls = vi.fn()
    const stop3 = watch(
      num,
      (_v, _ov, onCleanup) => {
        calls()
        onCleanup(cleanup3)
        throw new Error('once-boom')
      },
      { once: true, flush: 'sync' },
    )
    expect(() => {
      num.value = 3
    }).toThrow('once-boom')
    expect(calls).toHaveBeenCalledTimes(1)
    expect(cleanup3).toHaveBeenCalledTimes(1)
    num.value = 4
    expect(calls).toHaveBeenCalledTimes(1)
    stop3()
    expect(cleanup3).toHaveBeenCalledTimes(1)

    // Manual stop() inside once callback (before or after onCleanup) cleans up exactly once
    const cleanup4 = vi.fn()
    const stop4 = watch(
      num,
      (_v, _ov, onCleanup) => {
        onCleanup(cleanup4)
        stop4()
      },
      { once: true, flush: 'sync' },
    )
    num.value = 5
    expect(cleanup4).toHaveBeenCalledTimes(1)

    const cleanup5 = vi.fn()
    const stop5 = watch(
      num,
      (_v, _ov, onCleanup) => {
        stop5()
        onCleanup(cleanup5)
      },
      { once: true, flush: 'sync' },
    )
    num.value = 6
    expect(cleanup5).toHaveBeenCalledTimes(1)
  })

  it('cancels pending queued microtask watchers when stop() is called before flush', async () => {
    const count = ref(0)
    const spy = vi.fn()
    const stop = watch(count, spy)

    count.value = 1
    stop()
    await nextTick()
    expect(spy).not.toHaveBeenCalled()
  })

  it('tracks shared DAG references at the maximum remaining numeric depth', async () => {
    const shared = { inner: { leaf: 1 } }
    const state = ref({
      deepBranch: { s: shared },
      shallowBranch: shared,
    })
    const spy = vi.fn()
    const stop = watch(state, spy, { deep: 3 })

    state.value.shallowBranch.inner.leaf = 2
    await nextTick()
    expect(spy).toHaveBeenCalledTimes(1)

    stop()
  })

  it('isolates errors across sibling post watchers and recovers from cascading cycle limits', async () => {
    const src = ref(0)
    const sibling = vi.fn()
    const stopBad = watch(src, () => {
      throw new Error('post-boom')
    })
    const stopGood = watch(src, sibling)

    const errors: unknown[] = []
    const onUnhandled = (err: unknown) => errors.push(err)
    // Run flush and observe sibling still runs even when first watcher throws
    src.value = 1
    try {
      await nextTick()
    } catch (err) {
      onUnhandled(err)
    }
    expect(sibling).toHaveBeenCalledTimes(1)
    expect(errors.length).toBeGreaterThanOrEqual(1)
    stopBad()
    stopGood()

    // Cascading infinite loop guard throws and leaves scheduler usable
    const a = ref(0)
    const stopLoop = watch(a, () => {
      a.value++
    })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    a.value = 1
    let loopError: unknown
    try {
      await nextTick()
    } catch (err) {
      loopError = err
    }
    stopLoop()
    warnSpy.mockRestore()
    errSpy.mockRestore()
    expect(loopError).toBeInstanceOf(Error)
    expect((loopError as Error).message).toMatch(/Maximum reactive flush iterations/)

    const after = ref(0)
    const afterSpy = vi.fn()
    const stopAfter = watch(after, afterSpy)
    after.value = 5
    await nextTick()
    expect(afterSpy).toHaveBeenCalledTimes(1)
    stopAfter()
  })
})
