import type { Ref } from '@vue-static-template/core/reactivity'
import { createStorageRef, type UseStorageOptions } from './storage.js'

export function useLocalStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T> {
  return createStorageRef('localStorage', key, defaultValue, options)
}
