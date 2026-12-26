import {
  _createScope,
  _onScopeDispose,
  batch,
  effect,
  shallowRef,
  unref,
  watch,
  type Ref,
  type WatchFlush,
} from '@vue-static-template/core/reactivity'
import type { StorageSerializer } from '../state/storage.js'
import {
  applyHtmlAttr,
  attachPageFlush,
  cloneValue,
  findUnsupportedJsonValue,
  getStoreSerializer,
  getStoreWebStorage,
  hasOwn,
  isPlainRecord,
  isReservedStoreKey,
  isWritableRef,
  resolvePersistedKeys,
} from './helpers.js'

export type StorePersist = 'local' | 'session' | false

export type StoreKey<T extends object> = Extract<keyof T, string>

export interface DefineStoreOptions<T extends object> {
  persist?: StorePersist
  key?: string
  pick?: readonly StoreKey<T>[]
  omit?: readonly StoreKey<T>[]
  htmlAttrs?: Partial<Record<StoreKey<T>, string>>
  serializer?: StorageSerializer<Record<string, unknown>>
  listenToStorageChanges?: boolean
  onError?: (error: unknown) => void
  flush?: WatchFlush
}

export interface StoreBuiltins {
  readonly $id: string
  $reset: () => void
  $dispose: () => void
}

export type Store<T extends object> = T & StoreBuiltins

export type StoreDefinition<T extends object> = () => Store<T>

type StoreRegistry = Map<string, Store<object>>

let windowRegistries: WeakMap<object, StoreRegistry> | undefined
let fallbackRegistry: StoreRegistry | undefined

function getStoreRegistry(): StoreRegistry {
  if (typeof window !== 'undefined') {
    if (!windowRegistries) windowRegistries = new WeakMap()
    let registry = windowRegistries.get(window)
    if (!registry) {
      registry = new Map()
      windowRegistries.set(window, registry)
    }
    return registry
  }
  if (!fallbackRegistry) fallbackRegistry = new Map()
  return fallbackRegistry
}

function readRecord(
  raw: string,
  serializer: StorageSerializer<Record<string, unknown>>,
): Record<string, unknown> {
  const parsed = serializer.read(raw)
  if (!isPlainRecord(parsed)) {
    throw new Error('Stored payload is not a plain object.')
  }
  return parsed
}

function buildStoreObject<T extends object>(
  setupResult: T,
  id: string,
  $reset: () => void,
  $dispose: () => void,
): Store<T> {
  const store = Object.defineProperties(
    {},
    Object.getOwnPropertyDescriptors(setupResult),
  ) as Store<T>
  Object.defineProperties(store, {
    $id: { value: id, enumerable: true, configurable: false, writable: false },
    $reset: { value: $reset, enumerable: true, configurable: true, writable: true },
    $dispose: { value: $dispose, enumerable: true, configurable: true, writable: true },
  })
  return store
}

function instantiateStore<T extends object>(
  id: string,
  setup: () => T,
  options: DefineStoreOptions<T> | undefined,
  registry: StoreRegistry,
): Store<T> {
  const scope = _createScope(true)
  let store!: Store<T>

  const setupStore = (): Store<T> => {
    const rawSetup = setup()
    const record = rawSetup as Record<string, unknown>
    const writableRefs = new Map<string, Ref<unknown>>()
    const initialSnapshots = new Map<string, unknown>()

    for (const key of Object.keys(record)) {
      if (isReservedStoreKey(key)) continue
      const candidate = record[key]
      if (!isWritableRef(candidate)) continue
      writableRefs.set(key, candidate)
      initialSnapshots.set(key, cloneValue(candidate.value))
    }

    const persist = options?.persist ?? false
    const onError = options?.onError
    const storageKey = options?.key ?? `vst:store:${id}`
    const persistedKeys = resolvePersistedKeys(
      [...writableRefs.keys()],
      options?.pick,
      options?.omit,
    )
    const storage =
      persist === false || persistedKeys.length === 0
        ? undefined
        : getStoreWebStorage(persist, onError)
    const hasCustomSerializer = options?.serializer !== undefined
    const serializer = getStoreSerializer(options?.serializer)

    if (storage) {
      let initialParsed: Record<string, unknown> | undefined
      try {
        const raw = storage.getItem(storageKey)
        if (raw !== null) initialParsed = readRecord(raw, serializer)
      } catch (error) {
        onError?.(error)
      }
      if (initialParsed) {
        const parsed = initialParsed
        batch(() => {
          for (const key of persistedKeys) {
            if (hasOwn(parsed, key)) {
              writableRefs.get(key)!.value = parsed[key]
            }
          }
        })
      }
    }

    if (options?.htmlAttrs) {
      for (const [propKey, attrName] of Object.entries(options.htmlAttrs)) {
        if (typeof attrName !== 'string' || !attrName || !hasOwn(record, propKey)) continue
        effect(() => {
          applyHtmlAttr(attrName, unref(record[propKey]))
        })
      }
    }

    let syncingFromEvent = false
    let resetting = false
    let resetChangedPersisted = false
    let pendingWrite = false
    let warnedPaths: Set<string> | undefined

    const writeStore = (): void => {
      if (!storage) return
      const payload: Record<string, unknown> = {}
      for (const key of persistedKeys) {
        const val = writableRefs.get(key)!.value
        payload[key] = val
        if (
          (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV &&
          !hasCustomSerializer
        ) {
          const hit = findUnsupportedJsonValue(val, key)
          if (hit && !warnedPaths?.has(hit.path)) {
            warnedPaths ??= new Set()
            warnedPaths.add(hit.path)
            console.warn(
              `[defineStore("${id}")] Persisted field "${hit.path}" contains non-JSON ${hit.typeName} which loses type information with default JSON serialization. Provide a custom \`serializer\` or exclude it via \`pick\`/\`omit\`.`,
            )
          }
        }
      }
      try {
        storage.setItem(storageKey, serializer.write(payload))
      } catch (error) {
        onError?.(error)
      }
    }

    const revision = shallowRef(0)
    const flushPending = (): void => {
      if (!pendingWrite) return
      pendingWrite = false
      writeStore()
    }
    const flushMode = options?.flush ?? 'post'
    const stopPost = storage && flushMode === 'post' ? watch(revision, flushPending) : undefined
    const removePageFlush = stopPost ? attachPageFlush(flushPending) : undefined

    const scheduleWrite = (): void => {
      if (!storage) return
      if (stopPost) {
        pendingWrite = true
        revision.value++
      } else {
        writeStore()
      }
    }

    const stopWatch = storage
      ? watch(
          persistedKeys.map((key) => writableRefs.get(key)!),
          () => {
            if (syncingFromEvent) return
            if (resetting) {
              resetChangedPersisted = true
              return
            }
            scheduleWrite()
          },
          { deep: true, flush: 'sync' },
        )
      : undefined

    const listenCrossTab = options?.listenToStorageChanges ?? persist === 'local'
    let removeStorageListener: (() => void) | undefined

    if (storage && listenCrossTab && typeof window.addEventListener === 'function') {
      const onStorage = (event: StorageEvent): void => {
        if (event.storageArea && event.storageArea !== storage) return
        if (event.key !== null && event.key !== storageKey) return

        pendingWrite = false
        syncingFromEvent = true
        let parsed: Record<string, unknown> | undefined
        if (event.key !== null && event.newValue !== null) {
          try {
            parsed = readRecord(event.newValue, serializer)
          } catch (error) {
            onError?.(error)
            parsed = undefined
          }
        }
        try {
          batch(() => {
            for (const key of persistedKeys) {
              writableRefs.get(key)!.value =
                parsed && hasOwn(parsed, key) ? parsed[key] : cloneValue(initialSnapshots.get(key))
            }
          })
        } finally {
          syncingFromEvent = false
        }
      }

      window.addEventListener('storage', onStorage)
      removeStorageListener = () => {
        window.removeEventListener('storage', onStorage)
      }
    }

    _onScopeDispose(() => {
      stopWatch?.()
      stopPost?.()
      removePageFlush?.()
      removeStorageListener?.()
      flushPending()
    })

    const $reset = (): void => {
      resetting = true
      resetChangedPersisted = false
      try {
        batch(() => {
          for (const [key, targetRef] of writableRefs) {
            targetRef.value = cloneValue(initialSnapshots.get(key))
          }
        })
      } finally {
        resetting = false
      }
      if (resetChangedPersisted) {
        resetChangedPersisted = false
        scheduleWrite()
      }
    }

    const $dispose = (): void => {
      if (registry.get(id) === store) {
        registry.delete(id)
      }
      scope.stop()
    }

    store = buildStoreObject(rawSetup, id, $reset, $dispose)
    return store
  }

  try {
    const created = scope.run(setupStore)!
    registry.set(id, created)
    return created
  } catch (error) {
    scope.stop()
    throw error
  }
}

/* @__NO_SIDE_EFFECTS__ */
export function defineStore<T extends object>(
  id: string,
  setup: () => T,
  options?: DefineStoreOptions<NoInfer<T>>,
): StoreDefinition<T> {
  return () => {
    const registry = getStoreRegistry()
    const existing = registry.get(id)
    if (existing) return existing as Store<T>
    return instantiateStore(id, setup, options, registry)
  }
}
