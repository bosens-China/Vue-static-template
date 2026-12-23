import {
  type Subscriber,
  hasDepsChanged,
  isObject,
  isRefValue,
  runTracked,
  runUntracked,
  stopSub,
} from './dep.js'
import { cancelWatcherJob, queueWatcherJob, type SchedulerJob } from './scheduler.js'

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

function createJob(fn: () => void): SchedulerJob {
  const job = fn as SchedulerJob
  Object.defineProperty(job, 'id', { value: ++nextJobId })
  return job
}

function readSourceValue(source: WatchSource<unknown>): unknown {
  return typeof source === 'function' ? (source as () => unknown)() : source.value
}

let activeWatcherCleanup: OnCleanup | null = null

function withWatcherCleanup<T>(cleanup: OnCleanup | null, fn: () => T): T {
  const prev = activeWatcherCleanup
  activeWatcherCleanup = cleanup
  try {
    return fn()
  } finally {
    activeWatcherCleanup = prev
  }
}

export function onWatcherCleanup(cleanupFn: () => void, failSilently = false): void {
  if (activeWatcherCleanup) activeWatcherCleanup(cleanupFn)
  else if (!failSilently) console.warn('[vue-static] onWatcherCleanup() has no active watcher.')
}

const NO_ERR = Symbol()

function createCleanupRunner(isStopped: () => boolean): [OnCleanup, () => void] {
  let cleanups: Array<() => void> = []
  return [
    (cb) => {
      if (isStopped()) cb()
      else cleanups.push(cb)
    },
    () => {
      if (!cleanups.length) return
      const fns = cleanups
      cleanups = []
      let firstErr: unknown = NO_ERR
      for (const fn of fns) {
        try {
          fn()
        } catch (err) {
          if (firstErr === NO_ERR) firstErr = err
        }
      }
      if (firstErr !== NO_ERR) throw firstErr
    },
  ]
}

function traverse(value: unknown, depth = Infinity, seen?: Map<unknown, number>): unknown {
  if (!isObject(value) || depth <= 0) return value
  const visited = seen ?? new Map<unknown, number>()
  if ((visited.get(value) ?? 0) >= depth) return value
  visited.set(value, depth)

  if (isRefValue(value)) {
    traverse((value as { value: unknown }).value, depth, visited)
    return value
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) traverse(value[i], depth - 1, visited)
    return value
  }
  if (value instanceof Map) {
    value.forEach((v, k) => {
      traverse(k, depth - 1, visited)
      traverse(v, depth - 1, visited)
    })
    return value
  }
  if (value instanceof Set) {
    value.forEach((v) => {
      traverse(v, depth - 1, visited)
    })
    return value
  }
  const proto = Object.getPrototypeOf(value)
  if (proto === null || proto === Object.prototype) {
    for (const key of Reflect.ownKeys(value)) {
      traverse((value as Record<PropertyKey, unknown>)[key], depth - 1, visited)
    }
  }
  return value
}

function resolveWatchFlush(flush: WatchFlush | undefined): WatchFlush {
  if ((flush as string | undefined) === 'pre') {
    throw new Error(
      "Unsupported watch option `flush: 'pre'`. Omit `flush` (defaults to `'post'`) or use `flush: 'sync'`.",
    )
  }
  return flush ?? 'post'
}

export function watchEffect(
  fn: (onCleanup: OnCleanup) => void,
  options?: WatchEffectOptions,
): WatchStopHandle {
  const flush = resolveWatchFlush(options?.flush)
  let stopped = false
  const [onCleanup, runCleanup] = createCleanupRunner(() => stopped)

  const execute = (): void => {
    if (stopped) return
    runCleanup()
    withWatcherCleanup(onCleanup, () => runTracked(sub, () => fn(onCleanup)))
  }

  const job = createJob(() => {
    if (stopped) return
    if (hasDepsChanged(sub)) execute()
  })

  const sub: Subscriber = {
    d: new Map(),
    n() {
      if (stopped) return
      if (flush === 'sync') {
        if (hasDepsChanged(sub)) execute()
      } else {
        queueWatcherJob(job)
      }
    },
  }

  execute()

  return () => {
    if (stopped) return
    stopped = true
    cancelWatcherJob(job)
    stopSub(sub)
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
  const flush = resolveWatchFlush(options?.flush)
  const maxDepth =
    options?.deep === true
      ? Infinity
      : typeof options?.deep === 'number' && options.deep > 0
        ? Math.floor(options.deep)
        : 0

  const getter = (): unknown => {
    const val = isMulti
      ? (source as readonly WatchSource<unknown>[]).map((s) => readSourceValue(s))
      : readSourceValue(source as WatchSource<unknown>)
    if (maxDepth > 0) {
      if (isMulti) {
        for (const item of val as unknown[]) traverse(item, maxDepth)
      } else {
        traverse(val, maxDepth)
      }
    }
    return val
  }

  let active = true
  let stopped = false
  let initialized = false
  let oldValue: unknown
  const [onCleanup, runCleanup] = createCleanupRunner(() => stopped)

  const hasChanged = (next: unknown, prev: unknown): boolean =>
    isMulti
      ? (next as unknown[]).length !== (prev as unknown[]).length ||
        (next as unknown[]).some((v, i) => !Object.is(v, (prev as unknown[])[i]))
      : !Object.is(next, prev)

  const job = createJob(() => {
    if (active && hasDepsChanged(sub)) evaluate()
  })

  const sub: Subscriber = {
    d: new Map(),
    n() {
      if (!active) return
      if (flush === 'sync') {
        if (hasDepsChanged(sub)) evaluate()
      } else {
        queueWatcherJob(job)
      }
    },
  }

  const stop: WatchStopHandle = () => {
    if (stopped) return
    stopped = true
    active = false
    cancelWatcherJob(job)
    stopSub(sub)
    runCleanup()
  }

  function invokeCallback(value: unknown, prevValue: unknown): void {
    runCleanup()
    if (options?.once) {
      active = false
      cancelWatcherJob(job)
      stopSub(sub)
    }
    try {
      withWatcherCleanup(onCleanup, () => {
        runUntracked(() => {
          ;(callback as WatchCallback<unknown, unknown>)(value, prevValue, onCleanup)
        })
      })
    } finally {
      if (options?.once) {
        stop()
      }
    }
  }

  function evaluate(): void {
    if (!active) return
    const nextValue = withWatcherCleanup(null, () => runTracked(sub, getter))
    if (!initialized) {
      initialized = true
      oldValue = nextValue
      if (options?.immediate) invokeCallback(nextValue, undefined)
      return
    }
    if (maxDepth === 0 && !hasChanged(nextValue, oldValue)) return
    const prevValue = oldValue
    oldValue = nextValue
    invokeCallback(nextValue, prevValue)
  }

  evaluate()
  return stop
}
