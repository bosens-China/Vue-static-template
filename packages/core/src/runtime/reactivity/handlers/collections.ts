import {
  type Dep,
  ITERATE_KEY,
  MAP_KEY_ITERATE_KEY,
  REF_BRAND,
  hasOwn,
  isObject,
  notifyDeps,
  notifyTarget,
  targetMap,
  trackKey,
} from '../dep.js'
import { objectToString, rawToProxy, toRaw, toRawValue, toReactive } from '../proxy.js'

type CollectionTarget = Map<unknown, unknown> | Set<unknown>

export function isSetTarget(target: object, rawType = objectToString.call(target)): boolean {
  return target instanceof Set || rawType === '[object Set]'
}

function resolveKey(
  target: CollectionTarget,
  key: unknown,
): [rawKey: unknown, storedKey: unknown, exists: boolean] {
  const rawKey = toRaw(key)
  if (target.has(rawKey)) return [rawKey, rawKey, true]
  if (key !== rawKey && target.has(key)) return [rawKey, key, true]
  if (isObject(rawKey)) {
    const proxyKey = rawToProxy.get(rawKey)
    if (proxyKey !== undefined && target.has(proxyKey)) return [rawKey, proxyKey, true]
  }
  return [rawKey, rawKey, false]
}

function wrapIterator<T, R>(
  inner: IterableIterator<T>,
  mapValue: (value: T) => R,
): IterableIterator<R> {
  return {
    next() {
      const step = inner.next()
      return step.done ? step : { value: mapValue(step.value), done: false }
    },
    [Symbol.iterator]() {
      return this
    },
  }
}

function createIter<T, R>(
  self: CollectionTarget,
  key: symbol,
  method: 'values' | 'entries' | 'keys',
  mapValue: (value: T) => R,
): IterableIterator<R> {
  const target = toRaw(self)
  trackKey(target, key)
  return wrapIterator((target[method] as () => IterableIterator<T>)(), mapValue)
}

function colValues(this: CollectionTarget): IterableIterator<unknown> {
  return createIter(this, ITERATE_KEY, 'values', toReactive)
}

function colEntries(this: CollectionTarget): IterableIterator<[unknown, unknown]> {
  return createIter(this, ITERATE_KEY, 'entries', ([k, v]: [unknown, unknown]) => [
    toReactive(k),
    toReactive(v),
  ])
}

const collectionInstrumentations: Record<PropertyKey, unknown> = {
  get(this: Map<unknown, unknown>, key: unknown): unknown {
    const target = toRaw(this)
    const [rawKey, storedKey, exists] = resolveKey(target, key)
    trackKey(target, rawKey)
    return exists ? toReactive(target.get(storedKey)) : undefined
  },

  has(this: CollectionTarget, key: unknown): boolean {
    const target = toRaw(this)
    const [rawKey, , exists] = resolveKey(target, key)
    trackKey(target, rawKey)
    return exists
  },

  set(this: Map<unknown, unknown>, key: unknown, value: unknown): Map<unknown, unknown> {
    const target = toRaw(this)
    const [rawKey, storedKey, exists] = resolveKey(target, key)
    const oldValue = exists ? target.get(storedKey) : undefined
    const rawValue = toRawValue(value)
    target.set(storedKey, rawValue)

    if (!exists) notifyTarget(target, rawKey, ITERATE_KEY, MAP_KEY_ITERATE_KEY)
    else if (!Object.is(rawValue, toRaw(oldValue))) notifyTarget(target, rawKey, ITERATE_KEY)
    return this
  },

  add(this: Set<unknown>, value: unknown): Set<unknown> {
    const target = toRaw(this)
    const [rawKey, , exists] = resolveKey(target, value)
    if (!exists) {
      target.add(toRawValue(value))
      notifyTarget(target, rawKey, ITERATE_KEY, MAP_KEY_ITERATE_KEY)
    }
    return this
  },

  delete(this: CollectionTarget, key: unknown): boolean {
    const target = toRaw(this)
    const [rawKey, storedKey, exists] = resolveKey(target, key)
    if (!exists) return false
    const result = target.delete(storedKey)
    if (result) notifyTarget(target, rawKey, ITERATE_KEY, MAP_KEY_ITERATE_KEY)
    return result
  },

  clear(this: CollectionTarget): void {
    const target = toRaw(this)
    if (target.size === 0) return
    const depsMap = targetMap.get(target)
    const deps: Array<Dep | undefined> = depsMap
      ? [depsMap.get(ITERATE_KEY), depsMap.get(MAP_KEY_ITERATE_KEY)]
      : []
    if (depsMap) {
      for (const k of target.keys()) deps.push(depsMap.get(toRaw(k)))
    }
    target.clear()
    if (depsMap) notifyDeps(deps)
  },

  forEach(
    this: CollectionTarget,
    callback: (value: unknown, key: unknown, collection: CollectionTarget) => void,
    thisArg?: unknown,
  ): void {
    const target = toRaw(this)
    trackKey(target, ITERATE_KEY)
    target.forEach((value: unknown, key: unknown) => {
      callback.call(thisArg, toReactive(value), toReactive(key), this)
    })
  },

  keys(this: CollectionTarget): IterableIterator<unknown> {
    return createIter(
      this,
      isSetTarget(toRaw(this)) ? ITERATE_KEY : MAP_KEY_ITERATE_KEY,
      'keys',
      toReactive,
    )
  },

  values: colValues,
  entries: colEntries,

  [Symbol.iterator](this: CollectionTarget): IterableIterator<unknown> {
    return isSetTarget(toRaw(this)) ? colValues.call(this) : colEntries.call(this)
  },
}

export const collectionHandlers: ProxyHandler<object> = {
  get(target, key, receiver) {
    if (key === REF_BRAND) return Reflect.get(target, key, receiver)
    if (key === 'size') {
      const rawTarget = toRaw(target) as CollectionTarget
      trackKey(rawTarget, MAP_KEY_ITERATE_KEY)
      return Reflect.get(rawTarget, 'size', rawTarget)
    }
    if (hasOwn(collectionInstrumentations, key) && key in target) {
      return Reflect.get(collectionInstrumentations, key, receiver)
    }
    const val = Reflect.get(target, key, target)
    if (typeof val === 'function') {
      trackKey(toRaw(target), ITERATE_KEY)
      return val.bind(target)
    }
    return val
  },
}
