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
  endBatch,
  hasDepsChanged,
  isRefValue,
  notifyDeps,
  runTracked,
  startBatch,
  stopSub,
  track,
  trigger,
  triggerEpoch,
} from './reactivity/dep.js'
import { toRaw, toReactive } from './reactivity/proxy.js'
import { recordScopeStop } from './reactivity/scope.js'
import type { WatchStopHandle } from './reactivity/watch.js'

export { nextTick } from './reactivity/scheduler.js'
export { useModel } from './reactivity/model.js'
export {
  _createScope,
  onInternalScopeDispose as _onScopeDispose,
  type InternalEffectScope,
} from './reactivity/scope.js'
export {
  onWatcherCleanup,
  watch,
  watchEffect,
  type OnCleanup,
  type WatchCallback,
  type WatchEffectOptions,
  type WatchFlush,
  type WatchOptions,
  type WatchSource,
  type WatchStopHandle,
} from './reactivity/watch.js'

type DomElement = typeof globalThis extends { Element: { prototype: infer E } } ? E : unknown

export interface Ref<T = unknown, S = T> extends VueRef<T, S> {
  get value(): T
  set value(_: S)
  readonly [REF_BRAND]?: true
}

export interface ShallowRef<T = unknown, S = T> extends VueShallowRef<T, S> {
  get value(): T
  set value(_: S)
  readonly [REF_BRAND]?: true
}

export interface ComputedRef<T = unknown> extends VueComputedRef<T> {
  readonly value: T
  readonly [REF_BRAND]?: true
}

export type MaybeRef<T = unknown> = T | Ref<T> | ShallowRef<T> | ComputedRef<T>
export type MaybeRefOrGetter<T = unknown> = MaybeRef<T> | (() => T)

export type TemplateRef<T extends DomElement | null = DomElement | null> = Readonly<
  VueShallowRef<T>
>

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
  if (isRefValue(initialValue)) return initialValue as Ref<unknown>
  let currentRaw = toRaw(initialValue)
  const dep = createDep()

  return {
    [REF_BRAND]: true,
    get value(): unknown {
      track(dep)
      return toReactive(currentRaw)
    },
    set value(next: unknown) {
      const nextRaw = isRefValue(next) ? next : toRaw(next)
      if (Object.is(currentRaw, nextRaw)) return
      currentRaw = nextRaw
      notifyDeps([dep])
    },
  } as Ref<unknown>
}

export function shallowRef<T>(value: T): ShallowRef<T>
export function shallowRef<T = undefined>(): ShallowRef<T | undefined>
/* @__NO_SIDE_EFFECTS__ */
export function shallowRef(initialValue?: unknown): ShallowRef<unknown> {
  let currentValue = initialValue
  const dep = createDep()

  return {
    [REF_BRAND]: true,
    get value(): unknown {
      track(dep)
      return currentValue
    },
    set value(next: unknown) {
      if (Object.is(currentValue, next)) return
      currentValue = next
      notifyDeps([dep])
    },
  } as ShallowRef<unknown>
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

export function batch<T>(fn: () => T): T {
  startBatch()
  try {
    return fn()
  } finally {
    endBatch()
  }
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

  const stop = recordScopeStop(() => {
    if (!active) return
    active = false
    stopSub(sub)
  })

  run()

  return stop
}
