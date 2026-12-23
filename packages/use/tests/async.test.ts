import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { _createScope, watchEffect } from '@vue-static-template/core/reactivity'
import {
  useAsyncAction,
  type AsyncActionArgs,
  type AsyncActionContext,
  type UseAsyncActionOptions,
} from '../src/index.js'

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useAsyncAction', () => {
  it('preserves omitted optional parameters and explicit values', async () => {
    const options: UseAsyncActionOptions<(string | number)[]> = { resetOnExecute: true }
    const action = useAsyncAction(async ({ signal }, query: string, page = 1) => {
      expectTypeOf(signal).toEqualTypeOf<AbortSignal>()
      expect(signal.aborted).toBe(false)
      return [query, page]
    }, options)
    expectTypeOf(action.execute).parameters.toEqualTypeOf<[string, number?]>()
    expect(await action.execute('test')).toEqual(['test', 1])
    expect(await action.execute('test', 3)).toEqual(['test', 3])
  })

  it('keeps the action context out of execute even with a business AbortSignal argument', async () => {
    const fn = async ({ signal }: AsyncActionContext, external: AbortSignal) => ({
      signal,
      external,
    })
    const action = useAsyncAction(fn)
    expectTypeOf(action.execute).parameters.toEqualTypeOf<AsyncActionArgs<typeof fn>>()
    expectTypeOf(action.execute).parameters.toEqualTypeOf<[AbortSignal]>()
    const external = new AbortController().signal
    const result = await action.execute(external)
    expect(result?.external).toBe(external)
    expect(result?.signal).toBeInstanceOf(AbortSignal)
    expect(result?.signal).not.toBe(external)
  })

  it('aborts on scope disposal and ignores late results', async () => {
    const scope = _createScope()
    const task = createDeferred<string>()
    let signal!: AbortSignal
    const action = scope.run(() =>
      useAsyncAction(async ({ signal: s }) => {
        signal = s
        return task.promise
      }),
    )!
    const result = action.execute()
    scope.stop()
    expect(signal.aborted).toBe(true)
    expect(action.pending.value).toBe(false)
    task.resolve('late')
    expect(await result).toBeUndefined()
    expect(action.data.value).toBeUndefined()
  })

  it('tracks pending, data, and error for async actions', async () => {
    const deferred = createDeferred<string>()
    const action = useAsyncAction(async (_ctx, name: string) => {
      const suffix = await deferred.promise
      return `${name}:${suffix}`
    })

    expect(action.pending.value).toBe(false)
    expect(action.data.value).toBeUndefined()
    expect(action.error.value).toBeUndefined()

    const run = action.execute('hello')
    expect(action.pending.value).toBe(true)

    deferred.resolve('world')
    const result = await run
    expect(result).toBe('hello:world')
    expect(action.data.value).toBe('hello:world')
    expect(action.pending.value).toBe(false)
    expect(action.error.value).toBeUndefined()
  })

  it('ignores stale responses and aborts previous AbortSignal on overlapping executes', async () => {
    const first = createDeferred<string>()
    const second = createDeferred<string>()
    const signals: AbortSignal[] = []

    const action = useAsyncAction(async ({ signal }, id: string) => {
      signals.push(signal)
      return id === 'first' ? first.promise : second.promise
    })

    const p1 = action.execute('first')
    expect(signals).toHaveLength(1)
    expect(signals[0]?.aborted).toBe(false)

    const p2 = action.execute('second')
    expect(signals).toHaveLength(2)
    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)

    second.resolve('fresh-result')
    expect(await p2).toBe('fresh-result')
    expect(action.data.value).toBe('fresh-result')
    expect(action.pending.value).toBe(false)

    first.resolve('stale-result')
    expect(await p1).toBeUndefined()
    expect(action.data.value).toBe('fresh-result')
    expect(action.error.value).toBeUndefined()
  })

  it('preserves a newer execution started by an abort listener', async () => {
    const deferred = createDeferred<string>()
    const calls: string[] = []
    let newest: AbortSignal | undefined
    const action = useAsyncAction(async ({ signal }, name: string) => {
      calls.push(name)
      if (name === 'first')
        signal.addEventListener('abort', () => {
          void action.execute('newest')
        })
      if (name === 'newest') newest = signal
      return deferred.promise
    })
    const first = action.execute('first')
    expect(await action.execute('second')).toBeUndefined()
    expect(calls).toEqual(['first', 'newest'])
    action.reset()
    expect(newest?.aborted).toBe(true)
    deferred.resolve('late')
    await first
    expect(action.data.value).toBeUndefined()
  })

  it('ignores stale rejections from superseded requests without polluting error or pending', async () => {
    const first = createDeferred<string>()
    const second = createDeferred<string>()

    const action = useAsyncAction(async (_ctx, id: string) =>
      id === 'first' ? first.promise : second.promise,
    )

    const p1 = action.execute('first')
    const p2 = action.execute('second')

    first.reject(new Error('stale failure'))
    expect(await p1).toBeUndefined()
    expect(action.error.value).toBeUndefined()
    expect(action.pending.value).toBe(true)

    second.resolve('ok')
    expect(await p2).toBe('ok')
    expect(action.data.value).toBe('ok')
    expect(action.pending.value).toBe(false)
  })

  it('handles errors safely by default and rethrows when throwOnError is true', async () => {
    const err = new Error('boom')
    const safeAction = useAsyncAction(async () => {
      throw err
    })

    expect(await safeAction.execute()).toBeUndefined()
    expect(safeAction.error.value).toBe(err)
    expect(safeAction.pending.value).toBe(false)

    const strictAction = useAsyncAction(
      async () => {
        throw err
      },
      { throwOnError: true },
    )

    await expect(strictAction.execute()).rejects.toThrow('boom')
    expect(strictAction.error.value).toBe(err)
    expect(strictAction.pending.value).toBe(false)
  })

  it('supports actions with no business arguments, reset(), resetOnExecute, and watcher cleanup', async () => {
    const d1 = createDeferred<number>()
    const signals: AbortSignal[] = []

    const action = useAsyncAction(
      async ({ signal }) => {
        signals.push(signal)
        return d1.promise
      },
      { initialData: 0, resetOnExecute: true },
    )

    expectTypeOf(action.execute).parameters.toEqualTypeOf<[]>()
    expect(action.data.value).toBe(0)
    const p1 = action.execute()
    expect(action.pending.value).toBe(true)

    action.reset()
    expect(signals[0]?.aborted).toBe(true)
    expect(action.pending.value).toBe(false)
    expect(action.data.value).toBe(0)
    expect(action.error.value).toBeUndefined()

    d1.resolve(99)
    expect(await p1).toBeUndefined()
    expect(action.data.value).toBe(0)

    const d2 = createDeferred<string>()
    let watcherSignal: AbortSignal | undefined
    const fn = vi.fn(async ({ signal }: AsyncActionContext) => {
      watcherSignal = signal
      return d2.promise
    })

    const create = () => useAsyncAction(fn)
    let scopedAction!: ReturnType<typeof create>
    const stop = watchEffect(() => {
      scopedAction = create()
    })

    const p2 = scopedAction.execute()
    expect(watcherSignal?.aborted).toBe(false)

    stop()
    expect(watcherSignal?.aborted).toBe(true)
    d2.resolve('late')
    expect(await p2).toBeUndefined()
    expect(scopedAction.data.value).toBeUndefined()
  })
})
