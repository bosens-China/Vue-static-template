export type { MaybeRefOrGetter, ReadonlyRef } from './types.js'

export {
  useElementEffect,
  type ElementEffectSetup,
  type ElementEffectTarget,
} from './dom/useElementEffect.js'
export { useEventListener, type EventListenerOptionsParam } from './dom/useEventListener.js'
export {
  useResizeObserver,
  type ResizeObserverTarget,
  type UseResizeObserverOptions,
} from './dom/useResizeObserver.js'
export {
  useIntersectionObserver,
  type IntersectionObserverTarget,
  type UseIntersectionObserverOptions,
} from './dom/useIntersectionObserver.js'
export {
  useClickOutside,
  type ClickOutsideIgnore,
  type ClickOutsideTarget,
  type UseClickOutsideOptions,
} from './dom/useClickOutside.js'
export { useMediaQuery, type UseMediaQueryReturn } from './dom/useMediaQuery.js'

export type { StorageSerializer, UseStorageOptions } from './state/storage.js'
export { useLocalStorage } from './state/useLocalStorage.js'
export { useSessionStorage } from './state/useSessionStorage.js'
export {
  useDebounce,
  type UseDebounceOptions,
  type UseDebounceReturn,
} from './state/useDebounce.js'
export {
  useThrottle,
  type UseThrottleOptions,
  type UseThrottleReturn,
} from './state/useThrottle.js'

export {
  useAsyncAction,
  type AsyncActionArgs,
  type AsyncActionContext,
  type UseAsyncActionOptions,
  type UseAsyncActionReturn,
} from './async/useAsyncAction.js'

export {
  defineStore,
  type DefineStoreOptions,
  type Store,
  type StoreBuiltins,
  type StoreDefinition,
  type StoreKey,
  type StorePersist,
} from './store/defineStore.js'
