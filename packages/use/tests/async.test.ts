import { describe, expect, it, vi } from 'vitest'
import { watchEffect } from '@vue-static-template/core/reactivity'
import { useAsyncAction } from '../src/index.js'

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
  it('tracks pending, data, and error for async actions', async () => {
    const deferred = createDeferred<string>()
    const action = useAsyncAction(async (name: string) => {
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

    const action = useAsyncAction(async (id: string, signal: AbortSignal) => {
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

  it('ignores stale rejections from superseded requests without polluting error or pending', async () => {
    const first = createDeferred<string>()
    const second = createDeferred<string>()

    const action = useAsyncAction(async (id: string) =>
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

  it('supports zero-arg AbortSignal functions, reset(), resetOnExecute, and watcher cleanup', async () => {
    const d1 = createDeferred<number>()
    const signals: AbortSignal[] = []

    const action = useAsyncAction(
      async (signal: AbortSignal) => {
        signals.push(signal)
        return d1.promise
      },
      { initialData: 0, resetOnExecute: true },
    )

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
    const fn = vi.fn(async (signal: AbortSignal) => {
      watcherSignal = signal
      return d2.promise
    })

    let scopedAction!: ReturnType<typeof useAsyncAction<typeof fn>>
    const stop = watchEffect(() => {
      scopedAction = useAsyncAction(fn)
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
