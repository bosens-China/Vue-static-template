import type {
  ComputedRef as VueComputedRef,
  Ref as VueRef,
  ShallowRef as VueShallowRef,
} from '@vue/reactivity'

const REF_BRAND = '__v_isRef'

type DomElement = typeof globalThis extends { Element: { prototype: infer E } } ? E : unknown

export interface Ref<T = unknown> extends VueRef<T, T> {
  value: T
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

const MAX_FLUSH_ITERATIONS = 100

interface Dep {
  readonly s: Set<Subscriber>
  v: number
  r?(): void
}

interface Subscriber {
  readonly c?: boolean
  readonly d: Map<Dep, number>
  n(): void
}

let activeSub: Subscriber | null = null
let batchDepth = 0
let triggerEpoch = 0
let isFlushing = false
const pendingSubs = new Set<Subscriber>()

function cleanupSub(sub: Subscriber): void {
  for (const dep of sub.d.keys()) dep.s.delete(sub)
  sub.d.clear()
}

function stopSub(sub: Subscriber): void {
  pendingSubs.delete(sub)
  cleanupSub(sub)
}

function runTracked<T>(sub: Subscriber, fn: () => T): T {
  cleanupSub(sub)
  const prev = activeSub
  activeSub = sub
  try {
    return fn()
  } finally {
    activeSub = prev
  }
}

function track(dep: Dep): void {
  if (!activeSub) return
  dep.s.add(activeSub)
  activeSub.d.set(dep, dep.v)
}

function hasDepsChanged(sub: Subscriber): boolean {
  for (const [dep, seenVersion] of sub.d) {
    if (dep.v !== seenVersion) return true
    if (dep.r) {
      try {
        dep.r()
      } catch {
        return true
      }
      if (dep.v !== seenVersion) return true
    }
  }
  return false
}

function flushPendingSubs(): void {
  if (isFlushing) return
  isFlushing = true
  let hasError = false
  let firstError: unknown
  let iterations = 0
  try {
    while (pendingSubs.size > 0) {
      if (++iterations > MAX_FLUSH_ITERATIONS) {
        pendingSubs.clear()
        throw new Error(`Maximum reactive flush iterations (${MAX_FLUSH_ITERATIONS}) exceeded`)
      }
      for (const sub of [...pendingSubs]) {
        if (!pendingSubs.delete(sub)) continue
        try {
          sub.n()
        } catch (err) {
          if (!hasError) {
            hasError = true
            firstError = err
          }
        }
      }
    }
  } finally {
    isFlushing = false
  }
  if (hasError) throw firstError
}

function trigger(subs: Set<Subscriber>): void {
  if (subs.size === 0) return
  batchDepth++
  try {
    for (const sub of [...subs]) {
      if (sub === activeSub) continue
      if (sub.c) sub.n()
      else pendingSubs.add(sub)
    }
  } finally {
    batchDepth--
  }
  if (batchDepth === 0 && !isFlushing && pendingSubs.size > 0) flushPendingSubs()
}

/* @__NO_SIDE_EFFECTS__ */
export function isRef<T = unknown>(value: unknown): value is Ref<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { [REF_BRAND]?: unknown })[REF_BRAND] === true
  )
}

/* @__NO_SIDE_EFFECTS__ */
export function unref<T>(value: MaybeRef<T>): T {
  return isRef(value) ? (value.value as T) : (value as T)
}

/* @__NO_SIDE_EFFECTS__ */
export function toValue<T>(source: MaybeRefOrGetter<T>): T {
  return typeof source === 'function' ? (source as () => T)() : unref(source)
}

export function ref<T>(value: T): Ref<T>
export function ref<T = undefined>(): Ref<T | undefined>
/* @__NO_SIDE_EFFECTS__ */
export function ref<T>(initialValue?: T): Ref<T | undefined> {
  let current = initialValue
  const dep: Dep = { s: new Set(), v: 0 }

  return {
    [REF_BRAND]: true,
    get value(): T | undefined {
      track(dep)
      return current
    },
    set value(next: T | undefined) {
      if (Object.is(current, next)) return
      current = next
      dep.v++
      triggerEpoch++
      trigger(dep.s)
    },
  } as Ref<T | undefined>
}

/* @__NO_SIDE_EFFECTS__ */
export function computed<T>(getter: () => T): ComputedRef<T> {
  let dirty = true
  let hasValue = false
  let lastNotifiedEpoch = 0
  let cached!: T

  const dep: Dep = { s: new Set(), v: 0, r: refresh }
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
    const prevActive = activeSub
    activeSub = null
    try {
      ;(callback as WatchCallback<unknown, unknown>)(value, prevValue, onCleanup)
    } finally {
      activeSub = prevActive
    }
  }

  evaluate()
  return stop
}
