import { isRef, type Ref } from '@vue-static-template/core/reactivity'
import type { StorageSerializer } from '../state/storage.js'

const hasOwnProp = Object.prototype.hasOwnProperty

export function hasOwn(target: object, key: string): boolean {
  return hasOwnProp.call(target, key)
}

export function isWritableRef(value: unknown): value is Ref<unknown> {
  if (!isRef(value)) return false
  let cur: object | null = value
  while (cur) {
    const desc = Object.getOwnPropertyDescriptor(cur, 'value')
    if (desc) return typeof desc.set === 'function' || desc.writable === true
    cur = Object.getPrototypeOf(cur) as object | null
  }
  return false
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function cloneValue<T>(value: T, seen = new WeakMap<object, unknown>()): T {
  if (value === null || typeof value !== 'object') return value
  if (seen.has(value)) return seen.get(value) as T
  if (value instanceof Date) return new Date(value.getTime()) as T
  if (Array.isArray(value)) {
    const out: unknown[] = []
    seen.set(value, out)
    for (let i = 0; i < value.length; i++) out[i] = cloneValue(value[i], seen)
    return out as T
  }
  if (value instanceof Map) {
    const out = new Map<unknown, unknown>()
    seen.set(value, out)
    value.forEach((v, k) => out.set(cloneValue(k, seen), cloneValue(v, seen)))
    return out as T
  }
  if (value instanceof Set) {
    const out = new Set<unknown>()
    seen.set(value, out)
    value.forEach((v) => out.add(cloneValue(v, seen)))
    return out as T
  }
  const proto: unknown = Object.getPrototypeOf(value)
  if (proto === Object.prototype || proto === null) {
    const out: Record<string, unknown> = proto === null ? Object.create(null) : {}
    seen.set(value, out)
    for (const key of Object.keys(value)) {
      out[key] = cloneValue((value as Record<string, unknown>)[key], seen)
    }
    return out as T
  }
  try {
    return structuredClone(value)
  } catch {
    return value
  }
}

export function getStoreWebStorage(
  persist: 'local' | 'session',
  onError?: (error: unknown) => void,
): Storage | undefined {
  if (typeof window === 'undefined') return undefined
  const key = persist === 'local' ? 'localStorage' : 'sessionStorage'
  try {
    return window[key]
  } catch (error) {
    onError?.(error)
    return undefined
  }
}

export function defaultStoreRead(raw: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(raw)
  if (!isPlainRecord(parsed)) {
    throw new Error('Stored payload is not a JSON object.')
  }
  return parsed
}

export function defaultStoreWrite(value: Record<string, unknown>): string {
  return JSON.stringify(value)
}

export function getStoreSerializer(
  custom?: StorageSerializer<Record<string, unknown>>,
): StorageSerializer<Record<string, unknown>> {
  return custom ?? { read: defaultStoreRead, write: defaultStoreWrite }
}

export function applyHtmlAttr(attrName: string, value: unknown): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  if (value === null || value === undefined || value === false) {
    document.documentElement.removeAttribute(attrName)
  } else {
    document.documentElement.setAttribute(attrName, String(value))
  }
}

export function isReservedStoreKey(key: string): boolean {
  return key === '$id' || key === '$reset' || key === '$dispose'
}

export function resolvePersistedKeys(
  writableKeys: readonly string[],
  pick?: readonly string[],
  omit?: readonly string[],
): string[] {
  const pickSet = pick ? new Set(pick) : undefined
  const omitSet = omit ? new Set(omit) : undefined
  const keys: string[] = []
  for (const key of writableKeys) {
    if (pickSet && !pickSet.has(key)) continue
    if (omitSet?.has(key)) continue
    keys.push(key)
  }
  return keys
}

export function findUnsupportedJsonValue(
  value: unknown,
  path: string,
  seen = new WeakSet<object>(),
): { path: string; typeName: string } | null {
  if (value === null || value === undefined) return null
  const kind = typeof value
  if (kind === 'string' || kind === 'number' || kind === 'boolean') return null
  if (kind === 'bigint' || kind === 'function' || kind === 'symbol') {
    return { path, typeName: kind }
  }
  if (kind !== 'object') return null
  const obj = value as object
  if (seen.has(obj)) return null
  seen.add(obj)
  if (obj instanceof Map) return { path, typeName: 'Map' }
  if (obj instanceof Set) return { path, typeName: 'Set' }
  if (obj instanceof Date) return { path, typeName: 'Date' }
  if (obj instanceof RegExp) return { path, typeName: 'RegExp' }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const hit = findUnsupportedJsonValue(obj[i], `${path}[${i}]`, seen)
      if (hit) return hit
    }
    return null
  }
  const proto: unknown = Object.getPrototypeOf(obj)
  if (proto !== Object.prototype && proto !== null) {
    const ctorName = (obj as { constructor?: { name?: string } }).constructor?.name
    return { path, typeName: ctorName || 'class instance' }
  }
  for (const [k, v] of Object.entries(obj)) {
    const hit = findUnsupportedJsonValue(v, `${path}.${k}`, seen)
    if (hit) return hit
  }
  return null
}

export function attachPageFlush(flush: () => void): (() => void) | undefined {
  const cleanups: Array<() => void> = []
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', flush)
    cleanups.push(() => window.removeEventListener('pagehide', flush))
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onVisibility)
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility))
  }
  if (cleanups.length === 0) return undefined
  return () => {
    for (const cleanup of cleanups) cleanup()
  }
}
