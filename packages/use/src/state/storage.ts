import {
  _onScopeDispose,
  batch,
  onWatcherCleanup,
  shallowRef,
  ref,
  watch,
  type Ref,
  type WatchFlush,
} from '@vue-static-template/core/reactivity'
import { attachPageFlush } from '../store/helpers.js'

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
type InPageListener = (raw: string | null) => void

let inPageListeners: WeakMap<Storage, Map<string, Set<InPageListener>>> | undefined

function getInPageBucket(storage: Storage, key: string, create: true): Set<InPageListener>
function getInPageBucket(
  storage: Storage,
  key: string,
  create: false,
): Set<InPageListener> | undefined
function getInPageBucket(
  storage: Storage,
  key: string,
  create: boolean,
): Set<InPageListener> | undefined {
  if (!inPageListeners) {
    if (!create) return undefined
    inPageListeners = new WeakMap()
  }
  let byKey = inPageListeners.get(storage)
  if (!byKey) {
    if (!create) return undefined
    byKey = new Map()
    inPageListeners.set(storage, byKey)
  }
  let bucket = byKey.get(key)
  if (!bucket && create) {
    bucket = new Set()
    byKey.set(key, bucket)
  }
  return bucket
}

function subscribeInPage(storage: Storage, key: string, listener: InPageListener): () => void {
  const bucket = getInPageBucket(storage, key, true)
  bucket.add(listener)
  return () => {
    bucket.delete(listener)
    if (bucket.size === 0) {
      inPageListeners?.get(storage)?.delete(key)
    }
  }
}

function notifyInPage(
  storage: Storage,
  key: string,
  raw: string | null,
  sender: InPageListener | undefined,
): void {
  const bucket = getInPageBucket(storage, key, false)
  if (!bucket || bucket.size === 0) return
  batch(() => {
    for (const listener of [...bucket]) {
      if (listener !== sender) listener(raw)
    }
  })
}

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
  let syncingHandled = false
  let hasDeferredSync = false
  let deferredSyncedValue: unknown
  let pendingWrite = false

  const applyRaw = (raw: string | null): void => {
    pendingWrite = false
    syncingFromEvent = true
    syncingHandled = false
    const prev = state.value
    try {
      state.value = raw === null ? getDefault() : serializer.read(raw)
    } catch (error) {
      onError?.(error)
      state.value = getDefault()
    } finally {
      syncingFromEvent = false
    }
    const next = state.value
    if (!syncingHandled && !Object.is(prev, next)) {
      deferredSyncedValue = next
      hasDeferredSync = true
    } else if (syncingHandled) {
      hasDeferredSync = false
      deferredSyncedValue = undefined
    }
  }

  const listenSameTab = options?.listenToStorageChanges !== false
  let onInPageSync: InPageListener | undefined
  let removeInPageListener: (() => void) | undefined
  if (listenSameTab) {
    onInPageSync = applyRaw
    removeInPageListener = subscribeInPage(storage, key, onInPageSync)
  }

  const write = (value: T): void => {
    let nextRaw: string | null
    try {
      if (value === undefined || (value === null && !hasCustomSerializer)) {
        storage.removeItem(key)
        nextRaw = null
      } else {
        nextRaw = serializer.write(value)
        storage.setItem(key, nextRaw)
      }
    } catch (error) {
      onError?.(error)
      return
    }
    notifyInPage(storage, key, nextRaw, onInPageSync)
  }

  // Identify local changes synchronously, then coalesce only their writes.
  const revision = shallowRef(0)
  const flushPending = (): void => {
    if (!pendingWrite) return
    pendingWrite = false
    write(state.value)
  }
  const stopPost = options?.flush === 'post' ? watch(revision, flushPending) : undefined
  const removePageFlush = stopPost ? attachPageFlush(flushPending) : undefined
  const stopWatch = watch(
    state,
    (next) => {
      if (syncingFromEvent) {
        syncingHandled = true
        return
      }
      if (hasDeferredSync) {
        const expected = deferredSyncedValue
        hasDeferredSync = false
        deferredSyncedValue = undefined
        if (Object.is(next, expected)) return
      }
      if (stopPost) {
        pendingWrite = true
        revision.value++
      } else write(next)
    },
    { deep: true, flush: 'sync' },
  )

  const listenCrossTab = options?.listenToStorageChanges ?? type === 'localStorage'
  let removeStorageListener: (() => void) | undefined

  if (listenCrossTab && typeof window.addEventListener === 'function') {
    const onStorage = (event: StorageEvent): void => {
      if (event.storageArea && event.storageArea !== storage) return
      if (event.key !== null && event.key !== key) return
      applyRaw(event.key === null ? null : event.newValue)
    }

    window.addEventListener('storage', onStorage)
    removeStorageListener = () => {
      window.removeEventListener('storage', onStorage)
    }
  }

  const stop = (): void => {
    stopWatch()
    stopPost?.()
    removePageFlush?.()
    removeInPageListener?.()
    removeStorageListener?.()
    flushPending()
  }
  onWatcherCleanup(stop, true)
  _onScopeDispose(stop)

  return state
}
