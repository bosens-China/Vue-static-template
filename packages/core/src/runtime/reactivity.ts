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

interface Subscriber {
  readonly isComputed: boolean
  readonly sources: Set<Set<Subscriber>>
  notify(): void
}

let activeSub: Subscriber | null = null
let batchDepth = 0
const pendingSubs = new Set<Subscriber>()

function cleanupSub(sub: Subscriber): void {
  for (const dep of sub.sources) {
    dep.delete(sub)
  }
  sub.sources.clear()
}

function track(subs: Set<Subscriber>): void {
  if (!activeSub) return
  subs.add(activeSub)
  activeSub.sources.add(subs)
}

function trigger(subs: Set<Subscriber>): void {
  if (subs.size === 0) return
  batchDepth++
  try {
    for (const sub of [...subs]) {
      if (sub === activeSub) continue
      if (sub.isComputed) {
        sub.notify()
      } else {
        pendingSubs.add(sub)
      }
    }
  } finally {
    batchDepth--
  }

  if (batchDepth === 0 && pendingSubs.size > 0) {
    while (pendingSubs.size > 0) {
      const queue = [...pendingSubs]
      pendingSubs.clear()
      for (const sub of queue) {
        sub.notify()
      }
    }
  }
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
  const subs = new Set<Subscriber>()

  return {
    [REF_BRAND]: true,
    get value(): T | undefined {
      track(subs)
      return current
    },
    set value(next: T | undefined) {
      if (Object.is(current, next)) return
      current = next
      trigger(subs)
    },
  } as Ref<T | undefined>
}

/* @__NO_SIDE_EFFECTS__ */
export function computed<T>(getter: () => T): ComputedRef<T> {
  const subs = new Set<Subscriber>()
  let dirty = true
  let cached: T

  const sub: Subscriber = {
    isComputed: true,
    sources: new Set(),
    notify() {
      if (dirty) return
      dirty = true
      trigger(subs)
    },
  }

  return {
    [REF_BRAND]: true,
    get value(): T {
      track(subs)
      if (dirty) {
        cleanupSub(sub)
        const prev = activeSub
        activeSub = sub
        try {
          cached = getter()
          dirty = false
        } finally {
          activeSub = prev
        }
      }
      return cached
    },
  } as ComputedRef<T>
}

export function effect(fn: () => void): WatchStopHandle {
  let active = true
  const sub: Subscriber = {
    isComputed: false,
    sources: new Set(),
    notify: run,
  }

  function run(): void {
    if (!active) return
    cleanupSub(sub)
    const prev = activeSub
    activeSub = sub
    try {
      fn()
    } finally {
      activeSub = prev
    }
  }

  run()

  return () => {
    if (!active) return
    active = false
    pendingSubs.delete(sub)
    cleanupSub(sub)
  }
}

export function watchEffect(fn: (onCleanup: OnCleanup) => void): WatchStopHandle {
  let cleanup: (() => void) | undefined
  const runCleanup = (): void => {
    if (!cleanup) return
    const cb = cleanup
    cleanup = undefined
    cb()
  }
  const onCleanup: OnCleanup = (cb) => {
    cleanup = cb
  }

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
  let cleanup: (() => void) | undefined

  const runCleanup = (): void => {
    if (!cleanup) return
    const cb = cleanup
    cleanup = undefined
    cb()
  }

  const onCleanup: OnCleanup = (cb) => {
    cleanup = cb
  }

  const stop: WatchStopHandle = () => {
    if (!active) return
    active = false
    pendingSubs.delete(sub)
    cleanupSub(sub)
    runCleanup()
  }

  const hasChanged = (next: unknown, prev: unknown): boolean => {
    if (isMulti && Array.isArray(next) && Array.isArray(prev)) {
      if (next.length !== prev.length) return true
      return next.some((v, i) => !Object.is(v, prev[i]))
    }
    return !Object.is(next, prev)
  }

  const sub: Subscriber = {
    isComputed: false,
    sources: new Set(),
    notify: evaluate,
  }

  function evaluate(): void {
    if (!active) return
    cleanupSub(sub)
    const prevActive = activeSub
    activeSub = sub
    let nextValue: unknown
    try {
      nextValue = getter()
    } finally {
      activeSub = prevActive
    }

    if (!initialized) {
      initialized = true
      oldValue = nextValue
      if (options?.immediate) {
        invokeCallback(nextValue, undefined)
      }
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
      pendingSubs.delete(sub)
      cleanupSub(sub)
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
