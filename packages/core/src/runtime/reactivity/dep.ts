import { swapActiveScope } from './scope.js'

export const REF_BRAND = '__v_isRef'
export const ITERATE_KEY = Symbol()
export const MAP_KEY_ITERATE_KEY = Symbol()
export const NO_ERR = Symbol()
export const MAX_FLUSH_ITERATIONS = 100

export interface Dep {
  readonly s: Set<Subscriber>
  v: number
  r?(): void
}

export interface Subscriber {
  /** Computed / eager propagator (or post-watcher job enqueuer) notified inline during trigger. */
  readonly c?: boolean
  /** Synchronous watcher flushed immediately after each atomic write, even inside `batch()`. */
  readonly s?: boolean
  readonly d: Map<Dep, number>
  n(): void
}

let activeSub: Subscriber | null = null
let pauseDepth = 0
let writeDepth = 0
let batchDepth = 0
export let triggerEpoch = 0
let flushMask = 0
const pendingSyncSubs = new Set<Subscriber>()
const pendingSubs = new Set<Subscriber>()
export const targetMap = new WeakMap<object, Map<unknown, Dep>>()
const hasOwnProp = Object.prototype.hasOwnProperty

export function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

export function hasOwn(target: object, key: PropertyKey): boolean {
  return hasOwnProp.call(target, key)
}

export function isRefValue(value: unknown): boolean {
  return isObject(value) && (value as { [REF_BRAND]?: unknown })[REF_BRAND] === true
}

export function flushOverflowError(): Error {
  return new Error(`Maximum reactive flush iterations (${MAX_FLUSH_ITERATIONS}) exceeded`)
}

export function createDep(r?: () => void): Dep {
  return { s: new Set(), v: 0, r }
}

export function pauseTracking(): void {
  pauseDepth++
}

export function resetTracking(): void {
  if (pauseDepth > 0) pauseDepth--
}

export function runAll(fns: Iterable<() => void>): void {
  let firstError: unknown = NO_ERR
  for (const fn of fns) {
    try {
      fn()
    } catch (err) {
      if (firstError === NO_ERR) firstError = err
    }
  }
  if (firstError !== NO_ERR) throw firstError
}

function finishFlush(err: unknown): void {
  if (!batchDepth && !writeDepth && !flushMask) err = flushQueue(pendingSubs, 2, err)
  if (err !== NO_ERR) throw err
}

export function batch<T>(fn: () => T): T {
  batchDepth++
  try {
    return fn()
  } finally {
    batchDepth--
    finishFlush(NO_ERR)
  }
}

export function startWrite(): void {
  writeDepth++
}

export function endWrite(): void {
  if (--writeDepth === 0) finishFlush(flushQueue(pendingSyncSubs, 1, NO_ERR))
}

function cleanupSub(sub: Subscriber): void {
  for (const dep of sub.d.keys()) dep.s.delete(sub)
  sub.d.clear()
}

export function stopSub(sub: Subscriber): void {
  pendingSubs.delete(sub)
  pendingSyncSubs.delete(sub)
  cleanupSub(sub)
}

export function runTracked<T>(sub: Subscriber, fn: () => T): T {
  cleanupSub(sub)
  const prevSub = activeSub
  const prevPause = pauseDepth
  activeSub = sub
  pauseDepth = 0
  try {
    return fn()
  } finally {
    activeSub = prevSub
    pauseDepth = prevPause
  }
}

export function runUntracked<T>(fn: () => T): T {
  const prevSub = activeSub
  activeSub = null
  try {
    return fn()
  } finally {
    activeSub = prevSub
  }
}

export function track(dep: Dep): void {
  if (!activeSub || pauseDepth > 0) return
  dep.s.add(activeSub)
  activeSub.d.set(dep, dep.v)
}

export function trackKey(target: object, key: unknown): void {
  if (!activeSub || pauseDepth > 0) return
  let depsMap = targetMap.get(target)
  if (!depsMap) {
    depsMap = new Map()
    targetMap.set(target, depsMap)
  }
  let dep = depsMap.get(key)
  if (!dep) {
    dep = createDep()
    depsMap.set(key, dep)
  }
  track(dep)
}

export function hasDepsChanged(sub: Subscriber): boolean {
  for (const [dep, seenVersion] of sub.d) {
    if (dep.v === seenVersion && dep.r) {
      try {
        dep.r()
      } catch {
        return true
      }
    }
    if (dep.v !== seenVersion) return true
  }
  return false
}

function flushQueue(queue: Set<Subscriber>, bit: number, prevError: unknown): unknown {
  if ((flushMask & bit) !== 0 || queue.size === 0) return prevError
  flushMask |= bit
  let firstError = prevError
  let iterations = 0
  const prevScope = swapActiveScope(null)
  try {
    runUntracked(() => {
      while (queue.size > 0) {
        if (++iterations > MAX_FLUSH_ITERATIONS) {
          queue.clear()
          if (firstError === NO_ERR) firstError = flushOverflowError()
          break
        }
        for (const sub of [...queue]) {
          if (!queue.delete(sub)) continue
          try {
            sub.n()
          } catch (err) {
            if (firstError === NO_ERR) firstError = err
          }
        }
      }
    })
  } finally {
    flushMask &= ~bit
    swapActiveScope(prevScope)
  }
  return firstError
}

export function trigger(subs: Set<Subscriber>): void {
  if (subs.size === 0) return
  writeDepth++
  try {
    for (const sub of [...subs]) {
      if (sub === activeSub) continue
      if (sub.c) sub.n()
      else (sub.s ? pendingSyncSubs : pendingSubs).add(sub)
    }
  } finally {
    endWrite()
  }
}

export function notifyDeps(deps: readonly (Dep | undefined)[]): void {
  let hasSubs = false
  for (const dep of deps) {
    if (dep) {
      dep.v++
      if (dep.s.size > 0) hasSubs = true
    }
  }
  if (!hasSubs) return
  triggerEpoch++
  writeDepth++
  try {
    for (const dep of deps) {
      if (dep && dep.s.size > 0) trigger(dep.s)
    }
  } finally {
    endWrite()
  }
}

export function notifyTarget(target: object, ...keys: unknown[]): void {
  const depsMap = targetMap.get(target)
  if (depsMap) notifyDeps(keys.map((key) => depsMap.get(key)))
}
