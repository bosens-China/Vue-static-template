import {
  onWatcherCleanup,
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
  defaultValue: T,
  serializer: StorageSerializer<T>,
  onError?: (error: unknown) => void,
): T {
  try {
    const raw = storage.getItem(key)
    if (raw === null) return defaultValue
    return serializer.read(raw)
  } catch (error) {
    onError?.(error)
    return defaultValue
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
  const initialValue = readFromStorage(storage, key, defaultValue, serializer, onError)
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

  const stopWatch = watch(
    state,
    (next) => {
      if (syncingFromEvent) return
      write(next)
    },
    {
      deep: true,
      flush: options?.flush ?? 'sync',
    },
  )

  const listen = options?.listenToStorageChanges ?? type === 'localStorage'
  let removeStorageListener: (() => void) | undefined

  if (listen && typeof window.addEventListener === 'function') {
    const onStorage = (event: StorageEvent): void => {
      if (event.storageArea && event.storageArea !== storage) return
      if (event.key !== null && event.key !== key) return

      syncingFromEvent = true
      try {
        if (event.key === null || event.newValue === null) {
          state.value = defaultValue
        } else {
          state.value = serializer.read(event.newValue)
        }
      } catch (error) {
        onError?.(error)
        state.value = defaultValue
      } finally {
        syncingFromEvent = false
      }
    }

    window.addEventListener('storage', onStorage)
    removeStorageListener = () => {
      window.removeEventListener('storage', onStorage)
    }
  }

  onWatcherCleanup(() => {
    stopWatch()
    removeStorageListener?.()
  }, true)

  return state
}
