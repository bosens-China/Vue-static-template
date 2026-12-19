import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  computed,
  effect,
  isRef,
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

  it('runs watchEffect immediately and invokes onCleanup before re-run and stop', () => {
    const query = ref('vue')
    const log: string[] = []

    const stop = watchEffect((onCleanup) => {
      const current = query.value
      log.push(`run:${current}`)
      onCleanup(() => log.push(`cleanup:${current}`))
    })

    expect(log).toEqual(['run:vue'])

    query.value = 'static'
    expect(log).toEqual(['run:vue', 'cleanup:vue', 'run:static'])

    stop()
    expect(log).toEqual(['run:vue', 'cleanup:vue', 'run:static', 'cleanup:static'])
  })

  it('supports watch on ref, getter, and multi-source arrays with immediate, once, and untracked callbacks', () => {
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
    expect(records).toEqual([[0, undefined]])

    count.value = 1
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
    expect(multiRecords).toEqual([['1:B', '1:A']])

    // once: true stopped automatically
    count.value = 2
    expect(multiRecords).toEqual([['1:B', '1:A']])
    stopMulti()
  })

  it('prevents watchEffect stop cleanup and watch once callbacks from re-triggering stopped watchers', () => {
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
})
