import type { Ref } from '@vue-static-template/core/reactivity'
import { createStorageRef, type UseStorageOptions } from './storage.js'

export function useSessionStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T> {
  return createStorageRef('sessionStorage', key, defaultValue, options)
}
