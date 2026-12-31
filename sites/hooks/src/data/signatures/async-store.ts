import type { CodeBlock } from '../types.js'

export const SIG_ASYNC_ACTION_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function useAsyncAction<TArgs extends unknown[], TData>(
  fn: (context: AsyncActionContext, ...args: TArgs) => Promise<TData>,
  options?: UseAsyncActionOptions<TData>,
): UseAsyncActionReturn<TData, TArgs>`,
}

export const SIG_ASYNC_ACTION_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export interface AsyncActionContext {
  readonly signal: AbortSignal
}

export type AsyncActionArgs<TFn extends (...args: never[]) => Promise<unknown>> =
  Parameters<TFn> extends [unknown, ...infer Rest] ? Rest : []

export interface UseAsyncActionOptions<TData> {
  initialData?: TData
  resetOnExecute?: boolean
  throwOnError?: boolean
}

export interface UseAsyncActionReturn<TData, TArgs extends unknown[]> {
  execute: (...args: TArgs) => Promise<TData | undefined>
  data: ShallowRef<TData | undefined>
  error: ShallowRef<unknown>
  pending: ShallowRef<boolean>
  reset: () => void
}

// Overload 1: preserves exact callback tuple & return type
export function useAsyncAction<
  TFn extends (context: AsyncActionContext, ...args: never[]) => Promise<unknown>,
>(
  fn: TFn,
  options?: UseAsyncActionOptions<Awaited<ReturnType<TFn>>>,
): UseAsyncActionReturn<Awaited<ReturnType<TFn>>, AsyncActionArgs<TFn>>

// Overload 2: explicit generic argument & return type
export function useAsyncAction<TArgs extends unknown[], TData>(
  fn: (context: AsyncActionContext, ...args: TArgs) => Promise<TData>,
  options?: UseAsyncActionOptions<TData>,
): UseAsyncActionReturn<TData, TArgs>`,
}

export const SIG_DEFINE_STORE_SHORT: CodeBlock = {
  lang: 'ts',
  content: `function defineStore<T extends object>(
  id: string,
  setup: () => T,
  options?: DefineStoreOptions<NoInfer<T>>,
): StoreDefinition<T>`,
}

export const SIG_DEFINE_STORE_TYPES: CodeBlock = {
  lang: 'ts',
  content: `export type StorePersist = 'local' | 'session' | false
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
export type StoreDefinition<T extends object> = () => Store<T>`,
}
