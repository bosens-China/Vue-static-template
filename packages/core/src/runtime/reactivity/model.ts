import {
  REF_BRAND,
  type Subscriber,
  createDep,
  hasDepsChanged,
  isRefValue,
  notifyDeps,
  runTracked,
  track,
} from './dep.js'
import { toRaw, toReactive } from './proxy.js'
import type { Ref } from '../reactivity.js'

/**
 * Runtime helper backing Vue 3.4 `defineModel()`.
 *
 * - Controlled mode (`hasProp()` is true): mirrors the parent-provided reactive prop
 *   and invokes `emitUpdate?.(next)` on writes while updating the local mirror immediately
 *   so synchronous reads reflect `next`.
 * - Uncontrolled mode (`hasProp()` is false): behaves as an independent local `ref(defaultValue)`
 *   so standalone components remain interactive.
 */
export function useModel<T>(
  getProp: () => T | undefined,
  emitUpdate: ((val: T) => void) | undefined,
  defaultValue: T,
  hasProp: () => boolean,
): Ref<T> {
  const dep = createDep()
  let localRaw: unknown = toRaw(defaultValue)
  let syncingProp = false

  const syncFromProp = (): boolean => {
    let controlled = false
    const propVal = runTracked(sub, () => {
      controlled = hasProp()
      return controlled ? getProp() : undefined
    })
    if (!controlled) return false
    const resolvedRaw = toRaw(propVal !== undefined ? propVal : defaultValue)
    if (!Object.is(localRaw, resolvedRaw)) {
      localRaw = resolvedRaw
      return true
    }
    return false
  }

  const sub: Subscriber = {
    c: true,
    d: new Map(),
    n() {
      if (!hasDepsChanged(sub)) return
      if (syncFromProp()) {
        syncingProp = true
        try {
          notifyDeps([dep])
        } finally {
          syncingProp = false
        }
      }
    },
  }

  syncFromProp()

  return {
    [REF_BRAND]: true,
    get value(): T {
      track(dep)
      return toReactive(localRaw) as T
    },
    set value(next: T) {
      const nextRaw = isRefValue(next) ? next : toRaw(next)
      if (Object.is(localRaw, nextRaw)) return
      localRaw = nextRaw
      notifyDeps([dep])
      if (!syncingProp && emitUpdate) {
        emitUpdate(next)
      }
    },
  } as Ref<T>
}
