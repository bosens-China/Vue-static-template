import { collectionHandlers, isSetTarget } from './handlers/collections.js'
import { isObject, isRefValue } from './dep.js'
import { baseHandlers } from './handlers/object-array.js'

export const rawToProxy = new WeakMap<object, object>()
const proxyToRaw = new WeakMap<object, object>()
export const objectToString = Object.prototype.toString

export const BUILTIN_SYMBOLS = new Set<symbol>()
for (const k of Object.getOwnPropertyNames(Symbol)) {
  if (k !== 'arguments' && k !== 'caller') {
    const val = (Symbol as unknown as Record<string, unknown>)[k]
    if (typeof val === 'symbol') BUILTIN_SYMBOLS.add(val)
  }
}

export function toRaw<T>(value: T): T {
  let current = value
  while (isObject(current) && proxyToRaw.has(current)) {
    current = proxyToRaw.get(current) as T
  }
  return current
}

export function toRawValue(value: unknown): unknown {
  return isRefValue(value) ? value : toRaw(value)
}

function isPlainObject(value: object): boolean {
  const g = globalThis as {
    Node?: abstract new () => unknown
    Element?: abstract new () => unknown
  }
  if (
    (typeof g.Node === 'function' && value instanceof g.Node) ||
    (typeof g.Element === 'function' && value instanceof g.Element)
  ) {
    return false
  }
  const proto: unknown = Object.getPrototypeOf(value)
  return (
    proto === null ||
    proto === Object.prototype ||
    (isObject(proto) &&
      Object.getPrototypeOf(proto) === null &&
      (proto as { constructor?: { name?: string } }).constructor?.name === 'Object')
  )
}

function selectHandlers(target: object): ProxyHandler<object> | null {
  if (Array.isArray(target)) return baseHandlers
  const rawType = objectToString.call(target)
  if (target instanceof Map || rawType === '[object Map]' || isSetTarget(target, rawType)) {
    return collectionHandlers
  }
  return rawType === '[object Object]' && isPlainObject(target) ? baseHandlers : null
}

export function toReactive<T>(value: T): T {
  if (!isObject(value) || isRefValue(value) || proxyToRaw.has(value)) return value
  const existing = rawToProxy.get(value)
  if (existing !== undefined) return existing as T
  if (!Object.isExtensible(value)) return value

  const handlers = selectHandlers(value)
  if (!handlers) return value

  const proxy = new Proxy(value, handlers)
  rawToProxy.set(value, proxy)
  proxyToRaw.set(proxy, value)
  return proxy as T
}
