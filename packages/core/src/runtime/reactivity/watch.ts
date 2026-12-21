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
      "Unsupported watch option `flush: 'pre'`. DOM updates are synchronous; omit `flush` (defaults to `'post'` microtask batching after DOM updates) or use `flush: 'sync'`.",
    )
  }
  return flush ?? 'post'
}

export function watchEffect(
  fn: (onCleanup: OnCleanup) => void,
  options?: WatchEffectOptions,
): WatchStopHandle {
  const flush = resolveWatchFlush(options?.flush)
  const [onCleanup, runCleanup] = createCleanupRunner()
  let stopped = false

  const execute = (): void => {
    if (stopped) return
    runCleanup()
    runTracked(sub, () => fn(onCleanup))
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
  const [onCleanup, runCleanup] = createCleanupRunner()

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

  const registerCleanup: OnCleanup = (cb) => {
    if (stopped) {
      cb()
      return
    }
    onCleanup(cb)
  }

  function invokeCallback(value: unknown, prevValue: unknown): void {
    runCleanup()
    if (options?.once) {
      active = false
      cancelWatcherJob(job)
      stopSub(sub)
    }
    try {
      runUntracked(() => {
        ;(callback as WatchCallback<unknown, unknown>)(value, prevValue, registerCleanup)
      })
    } finally {
      if (options?.once) {
        stop()
      }
    }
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
    if (maxDepth === 0 && !hasChanged(nextValue, oldValue)) return
    const prevValue = oldValue
    oldValue = nextValue
    invokeCallback(nextValue, prevValue)
  }

  evaluate()
  return stop
}
