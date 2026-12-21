import type {
  ComputedRef as VueComputedRef,
  Ref as VueRef,
  ShallowRef as VueShallowRef,
  UnwrapRef as VueUnwrapRef,
} from '@vue/reactivity'
import {
  REF_BRAND,
  type Subscriber,
  createDep,
  hasDepsChanged,
  isRefValue,
  notifyDeps,
  runTracked,
  runUntracked,
  stopSub,
  track,
  trigger,
  triggerEpoch,
} from './reactivity/dep.js'
import { toRaw, toReactive } from './reactivity/proxy.js'

type DomElement = typeof globalThis extends { Element: { prototype: infer E } } ? E : unknown

export interface Ref<T = unknown, S = T> extends VueRef<T, S> {
  get value(): T
  set value(_: S)
  readonly [REF_BRAND]?: true
}

export interface ComputedRef<T = unknown> extends VueComputedRef<T> {
  readonly value: T
  readonly [REF_BRAND]?: true
}

export type MaybeRef<T = unknown> = T | Ref<T> | ComputedRef<T>
export type MaybeRefOrGetter<T = unknown> = MaybeRef<T> | (() => T)

export type TemplateRef<T extends DomElement | null = DomElement | null> = Readonly<
  VueShallowRef<T>
>

export type WatchSource<T = unknown> = Ref<T> | ComputedRef<T> | (() => T)
export type OnCleanup = (cleanupFn: () => void) => void
export type WatchStopHandle = () => void

export interface WatchOptions {
  immediate?: boolean
  once?: boolean
}

export type WatchCallback<V = unknown, OV = unknown> = (
  value: V,
  oldValue: OV,
  onCleanup: OnCleanup,
) => void

/* @__NO_SIDE_EFFECTS__ */
export function isRef<T = unknown>(value: unknown): value is Ref<T> {
  return isRefValue(value)
}

/* @__NO_SIDE_EFFECTS__ */
export function unref<T>(value: MaybeRef<T>): T {
  return isRef(value) ? (value.value as T) : (value as T)
}

/* @__NO_SIDE_EFFECTS__ */
export function toValue<T>(source: MaybeRefOrGetter<T>): T {
  return typeof source === 'function' ? (source as () => T)() : unref(source)
}

export function ref<T>(
  value: T,
): [0] extends [1 & T] ? Ref<T> : [T] extends [Ref] ? T : Ref<VueUnwrapRef<T>, VueUnwrapRef<T> | T>
export function ref<T = undefined>(): Ref<T | undefined>
/* @__NO_SIDE_EFFECTS__ */
export function ref(initialValue?: unknown): Ref<unknown> {
  if (isRef(initialValue)) return initialValue
  let currentRaw = toRaw(initialValue)
  const dep = createDep()

  return {
    [REF_BRAND]: true,
    get value(): unknown {
      track(dep)
      return toReactive(currentRaw)
    },
    set value(next: unknown) {
      const nextRaw = isRef(next) ? next : toRaw(next)
      if (Object.is(currentRaw, nextRaw)) return
      currentRaw = nextRaw
      notifyDeps([dep])
    },
  } as Ref<unknown>
}

/* @__NO_SIDE_EFFECTS__ */
export function computed<T>(getter: () => T): ComputedRef<T> {
  let dirty = true
  let hasValue = false
  let lastNotifiedEpoch = 0
  let cached!: T

  const dep = createDep(refresh)
  const sub: Subscriber = {
    c: true,
    d: new Map(),
    n() {
      dirty = true
      if (lastNotifiedEpoch === triggerEpoch) return
      lastNotifiedEpoch = triggerEpoch
      trigger(dep.s)
    },
  }

  function refresh(): void {
    if (!dirty) return
    if (hasValue && sub.d.size > 0 && !hasDepsChanged(sub)) {
      dirty = false
      return
    }
    try {
      const next = runTracked(sub, getter)
      if (!hasValue || !Object.is(cached, next)) {
        cached = next
        hasValue = true
        dep.v++
      }
      dirty = false
    } catch (err) {
      hasValue = false
      dep.v++
      throw err
    }
  }

  return {
    [REF_BRAND]: true,
    get value(): T {
      try {
        refresh()
        return cached
      } finally {
        track(dep)
      }
    },
  } as ComputedRef<T>
}

export function effect(fn: () => void): WatchStopHandle {
  let active = true
  const sub: Subscriber = {
    d: new Map(),
    n() {
      if (active && hasDepsChanged(sub)) run()
    },
  }

  function run(): void {
    if (active) runTracked(sub, fn)
  }

  run()

  return () => {
    if (!active) return
    active = false
    stopSub(sub)
  }
}

function createCleanupRunner(): [OnCleanup, () => void] {
  let cleanup: (() => void) | undefined
  return [
    (cb) => {
      cleanup = cb
    },
    () => {
      if (!cleanup) return
      const cb = cleanup
      cleanup = undefined
      cb()
    },
  ]
}

export function watchEffect(fn: (onCleanup: OnCleanup) => void): WatchStopHandle {
  const [onCleanup, runCleanup] = createCleanupRunner()
  const stopEffect = effect(() => {
    runCleanup()
    fn(onCleanup)
  })
  return () => {
    stopEffect()
    runCleanup()
  }
}

type MapWatchSources<T extends readonly WatchSource<unknown>[]> = {
  -readonly [K in keyof T]: T[K] extends WatchSource<infer V> ? V : never
}

export function watch<T>(
  source: WatchSource<T>,
  callback: WatchCallback<T, T | undefined>,
  options?: WatchOptions,
): WatchStopHandle
export function watch<T extends readonly WatchSource<unknown>[]>(
  sources: readonly [...T],
  callback: WatchCallback<MapWatchSources<T>, MapWatchSources<T> | undefined>,
  options?: WatchOptions,
): WatchStopHandle
export function watch(
  source: WatchSource<unknown> | readonly WatchSource<unknown>[],
  callback: WatchCallback<never, never>,
  options?: WatchOptions,
): WatchStopHandle {
  const isMulti = Array.isArray(source)
  const getter: () => unknown = isMulti
    ? () => (source as readonly WatchSource<unknown>[]).map((s) => toValue(s))
    : () => toValue(source as WatchSource<unknown>)

  let active = true
  let initialized = false
  let oldValue: unknown
  const [onCleanup, runCleanup] = createCleanupRunner()

  const stop: WatchStopHandle = () => {
    if (!active) return
    active = false
    stopSub(sub)
    runCleanup()
  }

  const hasChanged = (next: unknown, prev: unknown): boolean =>
    isMulti
      ? (next as unknown[]).length !== (prev as unknown[]).length ||
        (next as unknown[]).some((v, i) => !Object.is(v, (prev as unknown[])[i]))
      : !Object.is(next, prev)

  const sub: Subscriber = {
    d: new Map(),
    n() {
      if (active && hasDepsChanged(sub)) evaluate()
    },
  }

  function evaluate(): void {
    if (!active) return
    const nextValue = runTracked(sub, getter)
    if (!initialized) {
      initialized = true
      oldValue = nextValue
      if (options?.immediate) invokeCallback(nextValue, undefined)
      return
    }
    if (!hasChanged(nextValue, oldValue)) return
    const prevValue = oldValue
    oldValue = nextValue
    invokeCallback(nextValue, prevValue)
  }

  function invokeCallback(value: unknown, prevValue: unknown): void {
    runCleanup()
    if (options?.once) {
      active = false
      stopSub(sub)
    }
    runUntracked(() => {
      ;(callback as WatchCallback<unknown, unknown>)(value, prevValue, onCleanup)
    })
  }

  evaluate()
  return stop
}
