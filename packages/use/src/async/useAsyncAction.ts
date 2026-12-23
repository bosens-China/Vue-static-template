import {
  _onScopeDispose,
  onWatcherCleanup,
  shallowRef,
  type ShallowRef,
} from '@vue-static-template/core/reactivity'

export interface AsyncActionContext {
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

export function useAsyncAction<
  TFn extends (context: AsyncActionContext, ...args: never[]) => Promise<unknown>,
>(
  fn: TFn,
  options?: UseAsyncActionOptions<Awaited<ReturnType<TFn>>>,
): UseAsyncActionReturn<Awaited<ReturnType<TFn>>, AsyncActionArgs<TFn>>
export function useAsyncAction<TArgs extends unknown[], TData>(
  fn: (context: AsyncActionContext, ...args: TArgs) => Promise<TData>,
  options?: UseAsyncActionOptions<TData>,
): UseAsyncActionReturn<TData, TArgs> {
  const data = shallowRef<TData | undefined>(options?.initialData)
  const error = shallowRef<unknown>(undefined)
  const pending = shallowRef(false)

  let requestId = 0
  let activeController: AbortController | undefined

  const abortCurrent = (): void => {
    const controller = activeController
    activeController = undefined
    controller?.abort()
  }

  const reset = (): void => {
    requestId++
    abortCurrent()
    data.value = options?.initialData
    error.value = undefined
    pending.value = false
  }

  const execute = async (...args: TArgs): Promise<TData | undefined> => {
    const id = ++requestId
    abortCurrent()
    // An abort listener may synchronously reset or start a newer action.
    if (id !== requestId) return undefined

    const controller = new AbortController()
    activeController = controller

    pending.value = true
    error.value = undefined
    if (options?.resetOnExecute) {
      data.value = options.initialData
    }

    try {
      const result = await fn({ signal: controller.signal }, ...args)
      if (id !== requestId) return undefined
      data.value = result
      return result
    } catch (err) {
      if (id !== requestId) return undefined
      error.value = err
      if (options?.throwOnError) throw err
      return undefined
    } finally {
      if (id === requestId) {
        activeController = undefined
        pending.value = false
      }
    }
  }

  const dispose = (): void => {
    requestId++
    abortCurrent()
    pending.value = false
  }
  onWatcherCleanup(dispose, true)
  _onScopeDispose(dispose)

  return {
    execute,
    data,
    error,
    pending,
    reset,
  }
}
