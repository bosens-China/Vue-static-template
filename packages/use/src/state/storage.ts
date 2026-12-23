import {
  _onScopeDispose,
  onWatcherCleanup,
  shallowRef,
  ref,
  watch,
  type Ref,
  type WatchFlush,
} from '@vue-static-template/core/reactivity'

export interface StorageSerializer<T> {
  read: (raw: string) => T
  write: (value: T) => string
}

export interface UseStorageOptions<T> {
  serializer?: StorageSerializer<T>
  listenToStorageChanges?: boolean
  onError?: (error: unknown) => void
  flush?: WatchFlush
}

type StorageType = 'localStorage' | 'sessionStorage'

function getWebStorage(type: StorageType, onError?: (error: unknown) => void): Storage | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    return window[type]
  } catch (error) {
    onError?.(error)
    return undefined
  }
}

function getDefaultSerializer<T>(defaultValue: T): StorageSerializer<T> {
  if (typeof defaultValue === 'string') {
    return {
      read: (raw) => raw as T,
      write: (value) => String(value),
    }
  }
  return {
    read: (raw) => JSON.parse(raw) as T,
    write: (value) => JSON.stringify(value),
  }
}

function readFromStorage<T>(
  storage: Storage,
  key: string,
  getDefault: () => T,
  serializer: StorageSerializer<T>,
  onError?: (error: unknown) => void,
): T {
  try {
    const raw = storage.getItem(key)
    if (raw === null) return getDefault()
    return serializer.read(raw)
  } catch (error) {
    onError?.(error)
    return getDefault()
  }
}

export function createStorageRef<T>(
  type: StorageType,
  key: string,
  defaultValue: T,
  options?: UseStorageOptions<T>,
): Ref<T> {
  const onError = options?.onError
  const storage = getWebStorage(type, onError)
  if (!storage) {
    return ref(defaultValue) as Ref<T>
  }

  const hasCustomSerializer = options?.serializer !== undefined
  const serializer = options?.serializer ?? getDefaultSerializer(defaultValue)
  // A deep mutation of the live ref must not change the value restored on clear.
  const getDefault = (): T => {
    if (defaultValue === null || typeof defaultValue !== 'object') return defaultValue
    if (!Array.isArray(defaultValue) && Object.getPrototypeOf(defaultValue) !== Object.prototype)
      return defaultValue
    try {
      return structuredClone(defaultValue)
    } catch {
      return defaultValue
    }
  }
  const initialValue = readFromStorage(storage, key, getDefault, serializer, onError)
  const state = ref(initialValue) as Ref<T>

  let syncingFromEvent = false

  const write = (value: T): void => {
    try {
      if (value === undefined || (value === null && !hasCustomSerializer)) {
        storage.removeItem(key)
      } else {
        storage.setItem(key, serializer.write(value))
      }
    } catch (error) {
      onError?.(error)
    }
  }

  // Identify local changes synchronously, then coalesce only their writes.
  const revision = shallowRef(0)
  let pendingWrite = false
  const flushPending = (): void => {
    if (!pendingWrite) return
    pendingWrite = false
    write(state.value)
  }
  const stopPost = options?.flush === 'post' ? watch(revision, flushPending) : undefined
  const stopWatch = watch(
    state,
    (next) => {
      if (syncingFromEvent) return
      if (stopPost) {
        pendingWrite = true
        revision.value++
      } else write(next)
    },
    { deep: true, flush: 'sync' },
  )

  const listen = options?.listenToStorageChanges ?? type === 'localStorage'
  let removeStorageListener: (() => void) | undefined

  if (listen && typeof window.addEventListener === 'function') {
    const onStorage = (event: StorageEvent): void => {
      if (event.storageArea && event.storageArea !== storage) return
      if (event.key !== null && event.key !== key) return

      pendingWrite = false
      syncingFromEvent = true
      try {
        if (event.key === null || event.newValue === null) {
          state.value = getDefault()
        } else {
          state.value = serializer.read(event.newValue)
        }
      } catch (error) {
        onError?.(error)
        state.value = getDefault()
      } finally {
        syncingFromEvent = false
      }
    }

    window.addEventListener('storage', onStorage)
    removeStorageListener = () => {
      window.removeEventListener('storage', onStorage)
    }
  }

  const stop = (): void => {
    stopWatch()
    stopPost?.()
    flushPending()
    removeStorageListener?.()
  }
  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)

  return state
}
