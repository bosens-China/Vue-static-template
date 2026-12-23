import {
  type Subscriber,
  hasDepsChanged,
  isObject,
  isRefValue,
  runAll,
  runTracked,
  runUntracked,
  stopSub,
} from './dep.js'
import { cancelWatcherJob, queueWatcherJob, type SchedulerJob } from './scheduler.js'
import { getActiveWatcherCleanup, recordScopeStop, withWatcherCleanup } from './scope.js'

export interface ReadableRef<T = unknown> {
  readonly value: T
}

export type WatchFlush = 'post' | 'sync'
export type WatchSource<T = unknown> = ReadableRef<T> | (() => T)
export type OnCleanup = (cleanupFn: () => void) => void
export type WatchStopHandle = () => void

export interface WatchEffectOptions {
  flush?: WatchFlush
}

export interface WatchOptions extends WatchEffectOptions {
  immediate?: boolean
  once?: boolean
  deep?: boolean | number
}

export type WatchCallback<V = unknown, OV = unknown> = (
  value: V,
  oldValue: OV,
  onCleanup: OnCleanup,
) => void

let nextJobId = 0

function readSourceValue(source: WatchSource<unknown>): unknown {
  return typeof source === 'function' ? (source as () => unknown)() : source.value
}

export function onWatcherCleanup(cleanupFn: () => void, failSilently = false): void {
  const register = getActiveWatcherCleanup()
  if (register) register(cleanupFn)
  else if (!failSilently) console.warn('[vue-static] onWatcherCleanup() has no active watcher.')
}

function traverse(value: unknown, depth = Infinity, seen = new Map<unknown, number>()): unknown {
  if (!isObject(value) || depth <= 0 || (seen.get(value) ?? 0) >= depth) return value
  seen.set(value, depth)
  if (isRefValue(value)) {
    traverse((value as { value: unknown }).value, depth, seen)
    return value
  }
  const next = depth - 1
  if (Array.isArray(value)) {
    for (const item of value) traverse(item, next, seen)
  } else if (value instanceof Map || value instanceof Set) {
    value.forEach((v: unknown, k: unknown) => {
      if (value instanceof Map) traverse(k, next, seen)
      traverse(v, next, seen)
    })
  } else {
    const proto = Object.getPrototypeOf(value)
    if (proto === null || proto === Object.prototype) {
      for (const key of Reflect.ownKeys(value)) {
        traverse((value as Record<PropertyKey, unknown>)[key], next, seen)
      }
    }
  }
  return value
}

function resolveWatchFlush(flush: WatchFlush | undefined): WatchFlush {
  if ((flush as string | undefined) === 'pre') {
    throw new Error("Unsupported watch option `flush: 'pre'`. Use `'post'` or `'sync'`.")
  }
  return flush ?? 'post'
}

function createWatchControl(
  flush: WatchFlush,
  run: () => void,
): [Subscriber, OnCleanup, () => void, WatchStopHandle, () => void] {
  let active = true
  let stopped = false
  let cleanups: Array<() => void> = []
  const onCleanup: OnCleanup = (cb) => {
    if (stopped) cb()
    else cleanups.push(cb)
  }
  const runCleanup = (): void => {
    if (!cleanups.length) return
    const fns = cleanups
    cleanups = []
    runAll(fns)
  }
  const job: SchedulerJob = Object.assign(
    () => {
      if (active && hasDepsChanged(sub)) run()
    },
    { id: ++nextJobId },
  )
  const sub: Subscriber = {
    // Post watchers only enqueue into the deduplicated microtask Set (never read computed.value eagerly).
    c: flush === 'post',
    s: flush === 'sync',
    d: new Map(),
    n() {
      if (!active) return
      if (flush === 'sync') {
        if (hasDepsChanged(sub)) run()
      } else {
        queueWatcherJob(job)
      }
    },
  }
  const deactivate = (): void => {
    active = false
    cancelWatcherJob(job)
    stopSub(sub)
  }
  const stop = recordScopeStop(() => {
    if (stopped) return
    stopped = true
    deactivate()
    runCleanup()
  })
  return [sub, onCleanup, runCleanup, stop, deactivate]
}

export function watchEffect(
  fn: (onCleanup: OnCleanup) => void,
  options?: WatchEffectOptions,
): WatchStopHandle {
  const [sub, onCleanup, runCleanup, stop] = createWatchControl(
    resolveWatchFlush(options?.flush),
    execute,
  )

  function execute(): void {
    runCleanup()
    withWatcherCleanup(onCleanup, () => runTracked(sub, () => fn(onCleanup)))
  }

  execute()
  return stop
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
  const flush = resolveWatchFlush(options?.flush)
  const deep = options?.deep
  const maxDepth =
    deep === true ? Infinity : typeof deep === 'number' && deep > 0 ? Math.floor(deep) : 0

  const getter = (): unknown => {
    const val = isMulti
      ? (source as readonly WatchSource<unknown>[]).map(readSourceValue)
      : readSourceValue(source as WatchSource<unknown>)
    if (maxDepth > 0) {
      for (const item of isMulti ? (val as unknown[]) : [val]) traverse(item, maxDepth)
    }
    return val
  }

  let initialized = false
  let oldValue: unknown
  const [sub, onCleanup, runCleanup, stop, deactivate] = createWatchControl(flush, evaluate)

  function invokeCallback(value: unknown, prevValue: unknown): void {
    runCleanup()
    if (options?.once) deactivate()
    try {
      withWatcherCleanup(onCleanup, () => {
        runUntracked(() => {
          ;(callback as WatchCallback<unknown, unknown>)(value, prevValue, onCleanup)
        })
      })
    } finally {
      if (options?.once) stop()
    }
  }

  function evaluate(): void {
    const nextValue = withWatcherCleanup(null, () => runTracked(sub, getter))
    if (!initialized) {
      initialized = true
      oldValue = nextValue
      if (options?.immediate) invokeCallback(nextValue, undefined)
      return
    }
    const changed = isMulti
      ? (nextValue as unknown[]).length !== (oldValue as unknown[]).length ||
        (nextValue as unknown[]).some((v, i) => !Object.is(v, (oldValue as unknown[])[i]))
      : !Object.is(nextValue, oldValue)
    if (maxDepth === 0 && !changed) return
    const prevValue = oldValue
    oldValue = nextValue
    invokeCallback(nextValue, prevValue)
  }

  evaluate()
  return stop
}
