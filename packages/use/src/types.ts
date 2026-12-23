import { isRef } from '@vue-static-template/core/reactivity'

export interface ReadonlyRef<T = unknown> {
  readonly value: T
}

export type MaybeRefOrGetter<T = unknown> = T | ReadonlyRef<T> | (() => T)

function isPlainRefBox(value: unknown): value is ReadonlyRef<unknown> {
  if (typeof value !== 'object' || value === null) return false
  if (Object.getPrototypeOf(value) !== Object.prototype) return false
  const keys = Object.keys(value)
  return keys.length === 1 && keys[0] === 'value'
}

export function resolveValue<T>(source: MaybeRefOrGetter<T>): T {
  if (typeof source === 'function') return (source as () => T)()
  if (isRef(source)) return source.value as T
  return source as T
}

export function resolveTarget<T>(source: MaybeRefOrGetter<T>): T {
  if (typeof source === 'function') return (source as () => T)()
  if (isRef(source) || isPlainRefBox(source)) return source.value as T
  return source as T
}
