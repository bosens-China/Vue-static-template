import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  computed,
  effect,
  isRef,
  nextTick,
  ref,
  toValue,
  unref,
  watch,
  watchEffect,
  type TemplateRef,
} from '../../src/runtime/reactivity.js'

describe('@vue-static-template/core/reactivity runtime', () => {
  it('tracks ref reads, skips equal writes, and notifies effects', () => {
    const count = ref(1)
    expect(isRef(count)).toBe(true)
    expect(isRef(1)).toBe(false)
    expect(isRef(null)).toBe(false)
    expect(unref(count)).toBe(1)
    expect(unref(42)).toBe(42)
    expect(toValue(count)).toBe(1)
    expect(toValue(() => count.value * 3)).toBe(3)
    expect(toValue('raw')).toBe('raw')

    const seen: number[] = []
    const stop = effect(() => {
      seen.push(count.value)
    })

    expect(seen).toEqual([1])
    count.value = 1
    expect(seen).toEqual([1])

    count.value = 2
    expect(seen).toEqual([1, 2])

    stop()
    count.value = 3
    expect(seen).toEqual([1, 2])
  })

  it('supports lazy cached computed and glitch-free diamond graphs', () => {
    const base = ref(2)
    const getterSpy = vi.fn(() => base.value * 10)
    const tenX = computed(getterSpy)
    const summary = computed(() => `${base.value}:${tenX.value}`)

    expect(isRef(tenX)).toBe(true)
    expect(getterSpy).not.toHaveBeenCalled()

    const snapshots: string[] = []
    const stop = effect(() => {
      snapshots.push(`${base.value}/${tenX.value}/${summary.value}`)
    })

    expect(getterSpy).toHaveBeenCalledTimes(1)
    expect(snapshots).toEqual(['2/20/2:20'])

    // Reading computed again uses cached value
    expect(tenX.value).toBe(20)
    expect(getterSpy).toHaveBeenCalledTimes(1)

    // Updating base triggers the diamond effect exactly once with consistent values
    base.value = 3
    expect(getterSpy).toHaveBeenCalledTimes(2)
    expect(snapshots).toEqual(['2/20/2:20', '3/30/3:30'])

    stop()
  })

  it('cleans up stale branch dependencies on dynamic conditional reads', () => {
    const toggle = ref(true)
    const a = ref('A')
    const b = ref('B')
    const runs = vi.fn()

    const stop = effect(() => {
      runs(toggle.value ? a.value : b.value)
    })

    expect(runs).toHaveBeenCalledTimes(1)
    expect(runs).toHaveBeenLastCalledWith('A')

    b.value = 'B2'
    expect(runs).toHaveBeenCalledTimes(1)

    toggle.value = false
    expect(runs).toHaveBeenCalledTimes(2)
    expect(runs).toHaveBeenLastCalledWith('B2')

    // `a` is no longer tracked after switching branch
    a.value = 'A2'
    expect(runs).toHaveBeenCalledTimes(2)

    stop()
  })

  it('runs watchEffect immediately and invokes onCleanup before re-run and stop', async () => {
    const query = ref('vue')
    const log: string[] = []

    const stop = watchEffect((onCleanup) => {
      const current = query.value
      log.push(`run:${current}`)
      onCleanup(() => log.push(`cleanup:${current}`))
    })

    expect(log).toEqual(['run:vue'])

    query.value = 'static'
    await nextTick()
    expect(log).toEqual(['run:vue', 'cleanup:vue', 'run:static'])

    stop()
    expect(log).toEqual(['run:vue', 'cleanup:vue', 'run:static', 'cleanup:static'])
  })

  it('supports watch on ref, getter, and multi-source arrays with immediate, once, and untracked callbacks', async () => {
    const count = ref(0)
    const label = ref('a')
    const unrelated = ref('x')

    const records: Array<[number, number | undefined]> = []
    const cleanups: string[] = []
    const stopSingle = watch(
      count,
      (val, oldVal, onCleanup) => {
        // Reading unrelated ref inside callback must NOT subscribe the watcher to it
        void unrelated.value
        records.push([val, oldVal])
        onCleanup(() => cleanups.push(`clean:${val}`))
      },
      { immediate: true },
    )

    expect(records).toEqual([[0, undefined]])
    unrelated.value = 'y'
    await nextTick()
    expect(records).toEqual([[0, undefined]])

    count.value = 1
    await nextTick()
    expect(records).toEqual([
      [0, undefined],
      [1, 0],
    ])
    expect(cleanups).toEqual(['clean:0'])

    stopSingle()
    expect(cleanups).toEqual(['clean:0', 'clean:1'])

    const multiRecords: Array<[string, string | undefined]> = []
    const stopMulti = watch(
      [count, () => label.value.toUpperCase()] as const,
      ([nextCount, nextLabel], prev) => {
        multiRecords.push([`${nextCount}:${nextLabel}`, prev ? `${prev[0]}:${prev[1]}` : undefined])
      },
      { once: true },
    )

    label.value = 'b'
    await nextTick()
    expect(multiRecords).toEqual([['1:B', '1:A']])

    // once: true stopped automatically
    count.value = 2
    await nextTick()
    expect(multiRecords).toEqual([['1:B', '1:A']])
    stopMulti()
  })

  it('prevents watchEffect stop cleanup and watch once callbacks from re-triggering stopped watchers', async () => {
    const flag = ref(0)
    const effectRuns = vi.fn()
    const stopEff = watchEffect((onCleanup) => {
      effectRuns(flag.value)
      onCleanup(() => {
        flag.value = 99
      })
    })
    expect(effectRuns).toHaveBeenCalledTimes(1)
    stopEff()
    await nextTick()
    expect(effectRuns).toHaveBeenCalledTimes(1)

    const num = ref(0)
    const onceRuns = vi.fn()
    watch(
      num,
      (val) => {
        onceRuns(val)
        num.value = val + 1
      },
      { once: true },
    )
    num.value = 1
    await nextTick()
    expect(onceRuns).toHaveBeenCalledTimes(1)
    expect(onceRuns).toHaveBeenCalledWith(1)
    expect(num.value).toBe(2)
  })

  it('exports TemplateRef type and aligns browser reactivity condition on core package root', () => {
    const mockElRef: TemplateRef<null> = ref(null)
    expect(mockElRef.value).toBeNull()

    const pkgPath = path.resolve(import.meta.dirname, '../../package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
      exports: Record<string, Record<string, string>>
    }
    expect(pkg.exports['.']?.browser).toBe('./dist/reactivity.js')
    expect(pkg.exports['./reactivity']?.browser).toBe('./dist/reactivity.js')
    expect(pkg.exports['./browser']?.browser).toBe('./dist/browser.js')
  })

  it('shares the exact singleton reactivity instance between built dist/browser.js and dist/reactivity.js', async () => {
    const distBrowserPath = path.resolve(import.meta.dirname, '../../dist/browser.js')
    const distReactivityPath = path.resolve(import.meta.dirname, '../../dist/reactivity.js')
    expect(fs.existsSync(distBrowserPath)).toBe(true)
    expect(fs.existsSync(distReactivityPath)).toBe(true)

    const browserBundleCode = fs.readFileSync(distBrowserPath, 'utf-8')
    expect(browserBundleCode).toContain('@vue-static-template/core/reactivity')
    expect(browserBundleCode).not.toContain('const pendingSubs = new Set')

    const browserMod = (await import('../../dist/browser.js')) as {
      ref: typeof ref
      computed: typeof computed
    }
    const reactivityMod = (await import('../../dist/reactivity.js')) as {
      ref: typeof ref
      effect: typeof effect
      watch: typeof watch
    }

    expect(browserMod.ref).toBe(reactivityMod.ref)
    const count = browserMod.ref(10)
    const doubled = browserMod.computed(() => count.value * 2)
    const observed: number[] = []
    const stop = reactivityMod.effect(() => {
      observed.push(doubled.value)
    })
    count.value = 25
    stop()
    expect(observed).toEqual([20, 50])
  })

  it('recovers cleanly after a computed getter throws and notifies downstream subscribers on subsequent writes', () => {
    const divisor = ref(2)
    const reciprocal = computed(() => {
      if (divisor.value === 0) throw new Error('divide-by-zero')
      return 10 / divisor.value
    })
    const formatted = computed(() => `val:${reciprocal.value}`)

    const log: string[] = []
    const stop = effect(() => {
      try {
        log.push(formatted.value)
      } catch (err) {
        log.push(`err:${(err as Error).message}`)
      }
    })
    expect(log).toEqual(['val:5'])

    // Throw on 0, then recover back to the exact pre-error cached value (5) and a new value (2)
    divisor.value = 0
    expect(log).toEqual(['val:5', 'err:divide-by-zero'])

    divisor.value = 2
    expect(log).toEqual(['val:5', 'err:divide-by-zero', 'val:5'])

    divisor.value = 5
    expect(log).toEqual(['val:5', 'err:divide-by-zero', 'val:5', 'val:2'])
    stop()
  })

  it('skips downstream effects when a recomputed value is Object.is-equal without diamond glitches or stale dirty state', () => {
    const num = ref(1)
    const paritySpy = vi.fn(() => num.value % 2)
    const parity = computed(paritySpy)
    const labelSpy = vi.fn(() => (parity.value === 0 ? 'even' : 'odd'))
    const label = computed(labelSpy)
    const effectRuns = vi.fn()

    const stopParity = effect(() => {
      effectRuns(label.value)
    })
    expect(effectRuns).toHaveBeenCalledTimes(1)
    expect(labelSpy).toHaveBeenCalledTimes(1)

    // 1 -> 3 keeps parity === 1: neither downstream computed `label` nor `effect` should re-run
    num.value = 3
    expect(paritySpy).toHaveBeenCalledTimes(2)
    expect(labelSpy).toHaveBeenCalledTimes(1)
    expect(effectRuns).toHaveBeenCalledTimes(1)

    // Next change 3 -> 4 flips parity to 0: must NOT be stuck in a stale notified/dirty state!
    num.value = 4
    expect(labelSpy).toHaveBeenCalledTimes(2)
    expect(effectRuns).toHaveBeenCalledTimes(2)
    expect(effectRuns).toHaveBeenLastCalledWith('even')
    stopParity()

    // Cancelling diamond: pos (+a) + neg (-a) === 0 always
    const a = ref(1)
    const pos = computed(() => a.value)
    const neg = computed(() => -a.value)
    const zeroSum = computed(() => pos.value + neg.value)
    const sumRuns = vi.fn()
    const stopDiamond = effect(() => {
      sumRuns(zeroSum.value)
    })
    expect(sumRuns).toHaveBeenCalledTimes(1)
    a.value = 2
    a.value = 99
    expect(sumRuns).toHaveBeenCalledTimes(1)
    stopDiamond()
  })

  it('coalesces re-entrant ref writes without double-firing, survives subscriber throws, and caps runaway flush loops', () => {
    // 1. Re-entrant write inside watch must NOT start a nested flush that double-fires shared effect
    const primary = ref(1)
    const derived = ref(10)
    const combinedLog: string[] = []

    const stopWatch = watch(
      primary,
      (v) => {
        derived.value = v * 10
      },
      { flush: 'sync' },
    )
    const stopShared = effect(() => {
      combinedLog.push(`${primary.value}:${derived.value}`)
    })
    expect(combinedLog).toEqual(['1:10'])

    primary.value = 2
    expect(combinedLog).toEqual(['1:10', '2:20'])
    stopWatch()
    stopShared()

    // 2. Thrown error in one subscriber still flushes remaining queued subscribers and keeps state clean
    const signal = ref(0)
    const survivor: number[] = []
    const stopThrower = effect(() => {
      if (signal.value === 1) throw new Error('sub-boom')
    })
    const stopSurvivor = effect(() => {
      survivor.push(signal.value)
    })
    expect(survivor).toEqual([0])
    expect(() => {
      signal.value = 1
    }).toThrow('sub-boom')
    expect(survivor).toEqual([0, 1])

    signal.value = 2
    expect(survivor).toEqual([0, 1, 2])
    stopThrower()
    stopSurvivor()

    // 3. Runaway self-triggering watch cycle throws a clear error after > 100 iterations and unwedges
    const runaway = ref(0)
    const stopRunaway = watch(
      runaway,
      (v) => {
        runaway.value = v + 1
      },
      { flush: 'sync' },
    )
    expect(() => {
      runaway.value = 1
    }).toThrow(/Maximum reactive flush iterations \(100\) exceeded/)
    stopRunaway()

    // Runtime remains healthy after runaway error
    const check = ref('ok')
    const after: string[] = []
    const stopCheck = effect(() => after.push(check.value))
    check.value = 'healthy'
    stopCheck()
    expect(after).toEqual(['ok', 'healthy'])
  })
})
