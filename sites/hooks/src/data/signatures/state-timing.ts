import type { CodeBlock } from '../types.js'

export const SIG_LOCAL_STORAGE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useLocalStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T>`,
}

export const SIG_STORAGE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface StorageSerializer<T> {
  read: (raw: string) => T
  write: (value: T) => string
}

export interface UseStorageOptions<T> {
  serializer?: StorageSerializer<T>
  listenToStorageChanges?: boolean
  onError?: (error: unknown) => void
  flush?: WatchFlush
}`,
}

export const SIG_SESSION_STORAGE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useSessionStorage<T>(
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T>`,
}

export const SIG_DEBOUNCE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useDebounce<T>(
  source: MaybeRefOrGetter<T>,
  delay?: MaybeRefOrGetter<number>, // default 200
  options?: UseDebounceOptions,
): UseDebounceReturn<T>`,
}

export const SIG_DEBOUNCE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface UseDebounceOptions {
  maxWait?: MaybeRefOrGetter<number>
}

export interface UseDebounceReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}`,
}

export const SIG_THROTTLE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useThrottle<T>(
  source: MaybeRefOrGetter<T>,
  interval?: MaybeRefOrGetter<number>, // default 200
  options?: UseThrottleOptions,
): UseThrottleReturn<T>`,
}

export const SIG_THROTTLE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface UseThrottleOptions {
  leading?: boolean
  trailing?: boolean
}

export interface UseThrottleReturn<T> extends ComputedRef<T> {
  readonly stop: WatchStopHandle
}`,
}
