import {
  type Dep,
  ITERATE_KEY,
  REF_BRAND,
  endWrite,
  hasOwn,
  isObject,
  isRefValue,
  notifyDeps,
  notifyTarget,
  pauseTracking,
  resetTracking,
  startWrite,
  targetMap,
  trackKey,
} from '../dep.js'
import { BUILTIN_SYMBOLS, rawToProxy, toRaw, toRawValue, toReactive } from '../proxy.js'

function isArrayIndex(key: unknown): boolean {
  if (typeof key !== 'string') return false
  const n = Number(key)
  return Number.isInteger(n) && n >= 0 && n < 4294967295 && String(n) === key
}

const arrayInstrumentations: Record<string, (...args: unknown[]) => unknown> = {}

for (const method of ['includes', 'indexOf', 'lastIndexOf'] as const) {
  arrayInstrumentations[method] = function (this: unknown[], ...args: unknown[]): unknown {
    const arr = toRaw(this)
    for (let i = 0; i < arr.length; i++) trackKey(arr, String(i))
    trackKey(arr, 'length')

    const fn = arr[method] as (...a: unknown[]) => unknown
    const res = fn.apply(arr, args)
    if (res !== -1 && res !== false) return res

    const [first, ...rest] = args
    for (const alt of [toRaw(first), isObject(first) ? rawToProxy.get(first) : undefined]) {
      if (alt !== undefined && alt !== first) {
        const altRes = fn.call(arr, alt, ...rest)
        if (altRes !== -1 && altRes !== false) return altRes
      }
    }
    return res
  }
}

;(
  ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin'] as const
).forEach((method, idx) => {
  const shouldPause = idx < 5
  arrayInstrumentations[method] = function (this: unknown[], ...args: unknown[]): unknown {
    if (shouldPause) pauseTracking()
    startWrite()
    try {
      return (Array.prototype[method] as (...a: unknown[]) => unknown).apply(this, args)
    } finally {
      endWrite()
      if (shouldPause) resetTracking()
    }
  }
})

export const baseHandlers: ProxyHandler<object> = {
  get(target, key, receiver) {
    if (key === REF_BRAND) return Reflect.get(target, key, receiver)
    const isArray = Array.isArray(target)
    if (isArray && hasOwn(arrayInstrumentations, key)) {
      return Reflect.get(arrayInstrumentations, key, receiver)
    }

    const skipTrack = key === '__proto__' || (typeof key === 'symbol' && BUILTIN_SYMBOLS.has(key))
    if (!skipTrack) trackKey(target, key)

    const res = Reflect.get(target, key, receiver)
    if (skipTrack) return res

    if (isObject(res)) {
      const desc = Reflect.getOwnPropertyDescriptor(target, key)
      if (desc && !desc.writable && !desc.configurable && !('get' in desc)) return res
    }

    return !isArray && isRefValue(res)
      ? toReactive((res as { value: unknown }).value)
      : toReactive(res)
  },

  set(target, key, value, receiver) {
    const rawValue = toRawValue(value)
    if (target !== toRaw(receiver)) return Reflect.set(target, key, rawValue, receiver)

    const isArray = Array.isArray(target)
    if (isArray && key === 'length') {
      const arr = target as unknown[]
      const oldLen = arr.length
      const result = Reflect.set(target, key, rawValue, receiver)
      const newLen = arr.length
      if (result && newLen !== oldLen) {
        const depsMap = targetMap.get(target)
        if (depsMap) {
          const deps: Array<Dep | undefined> = [depsMap.get('length'), depsMap.get(ITERATE_KEY)]
          if (newLen < oldLen) {
            for (const [depKey, dep] of depsMap) {
              if (isArrayIndex(depKey) && Number(depKey) >= newLen) deps.push(dep)
            }
          }
          notifyDeps(deps)
        }
      }
      return result
    }

    const oldLen = isArray ? (target as unknown[]).length : 0
    const hadKey =
      isArray && isArrayIndex(key)
        ? Number(key) < oldLen && hasOwn(target, key)
        : hasOwn(target, key)
    const oldValue = (target as Record<PropertyKey, unknown>)[key]

    if (!isArray && hadKey && isRefValue(oldValue) && !isRefValue(value)) {
      const valDesc = Object.getOwnPropertyDescriptor(oldValue, 'value')
      if (valDesc && !valDesc.set) return false
      ;(oldValue as { value: unknown }).value = value
      return true
    }

    if (!Reflect.set(target, key, rawValue, receiver)) return false

    if (!hadKey) {
      if (isArray && isArrayIndex(key) && Number(key) >= oldLen) {
        notifyTarget(target, key, ITERATE_KEY, 'length')
      } else {
        notifyTarget(target, key, ITERATE_KEY)
      }
    } else if (!Object.is(rawValue, toRaw(oldValue))) {
      notifyTarget(target, key)
    }

    return true
  },

  deleteProperty(target, key) {
    const hadKey = hasOwn(target, key)
    const result = Reflect.deleteProperty(target, key)
    if (result && hadKey) notifyTarget(target, key, ITERATE_KEY)
    return result
  },

  has(target, key) {
    const result = Reflect.has(target, key)
    if (typeof key !== 'symbol' || !BUILTIN_SYMBOLS.has(key)) trackKey(target, key)
    return result
  },

  ownKeys(target) {
    trackKey(target, ITERATE_KEY)
    return Reflect.ownKeys(target)
  },
}
