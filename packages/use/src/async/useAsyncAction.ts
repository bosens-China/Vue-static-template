import { onWatcherCleanup, shallowRef, type ShallowRef } from '@vue-static-template/core/reactivity'

export type AsyncActionArgs<TFn extends (...args: never[]) => Promise<unknown>> =
  Parameters<TFn> extends [...infer Rest, AbortSignal]
    ? Rest
    : Parameters<TFn> extends [...infer Rest, AbortSignal | undefined]
      ? Rest
      : Required<Parameters<TFn>> extends [...infer Rest, AbortSignal]
        ? Rest
        : Parameters<TFn>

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

export function useAsyncAction<TFn extends (...args: never[]) => Promise<unknown>>(
  fn: TFn,
  options?: UseAsyncActionOptions<Awaited<ReturnType<TFn>>>,
): UseAsyncActionReturn<Awaited<ReturnType<TFn>>, AsyncActionArgs<TFn>> {
  type TData = Awaited<ReturnType<TFn>>
  type TArgs = AsyncActionArgs<TFn>

  const data = shallowRef<TData | undefined>(options?.initialData)
  const error = shallowRef<unknown>(undefined)
  const pending = shallowRef(false)

  let requestId = 0
  let activeController: AbortController | undefined

  const abortCurrent = (): void => {
    if (activeController) {
      activeController.abort()
      activeController = undefined
    }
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

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
    activeController = controller

    pending.value = true
    error.value = undefined
    if (options?.resetOnExecute) {
      data.value = options.initialData
    }

    const invoke = fn as unknown as (...callArgs: unknown[]) => Promise<TData>

    try {
      const result = controller ? await invoke(...args, controller.signal) : await invoke(...args)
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

  onWatcherCleanup(() => {
    requestId++
    abortCurrent()
  }, true)

  return {
    execute,
    data,
    error,
    pending,
    reset,
  }
}
