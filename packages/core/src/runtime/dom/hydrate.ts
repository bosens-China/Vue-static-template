import {
  NOOP_HANDLE,
  collectHydrateTargets,
  createHydrator,
  type ChildUpdateHandle,
  type LazyHydrationHandle,
} from './hydrate-core.js'

export { hydrateOnInteraction } from './interaction.js'
export type { ChildUpdateHandle, LazyHydrationHandle }

export interface HydrateVisibleInit {
  root?: unknown
  rootMargin?: string
  threshold?: number | number[]
}

interface IntersectionEntryLike {
  isIntersecting: boolean
}

interface IntersectionObserverLike {
  observe: (target: unknown) => void
  disconnect: () => void
}

type IntersectionObserverCtor = new (
  callback: (entries: readonly IntersectionEntryLike[]) => void,
  options?: HydrateVisibleInit,
) => IntersectionObserverLike

interface MediaQueryListLike {
  matches: boolean
  addEventListener?: (type: string, listener: (e: { matches: boolean }) => void) => void
  removeEventListener?: (type: string, listener: (e: { matches: boolean }) => void) => void
  addListener?: (listener: (e: { matches: boolean }) => void) => void
  removeListener?: (listener: (e: { matches: boolean }) => void) => void
}

export function hydrateOnVisible<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  opts?: HydrateVisibleInit,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const targets = collectHydrateTargets(el)
  if (targets.length === 0) return NOOP_HANDLE
  const arm = (): void => {
    const IO = (globalThis as { IntersectionObserver?: IntersectionObserverCtor })
      .IntersectionObserver
    if (typeof IO !== 'function') {
      trigger()
      return
    }
    const io = new IO((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          io.disconnect()
          trigger()
          break
        }
      }
    }, opts)
    for (const target of targets) io.observe(target)
  }
  const { handle, trigger } = createHydrator(el, load, init, { rearm: arm })
  arm()
  return handle
}

export function hydrateOnIdle<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  maxTimeout?: number,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const arm = (): void => {
    const ric = (
      globalThis as {
        requestIdleCallback?: (cb: () => void, options?: { timeout?: number }) => number
      }
    ).requestIdleCallback
    if (typeof ric === 'function') {
      if (maxTimeout !== undefined) ric(trigger, { timeout: maxTimeout })
      else ric(trigger)
    } else {
      setTimeout(trigger, 1)
    }
  }
  const { handle, trigger } = createHydrator(el, load, init, { rearm: arm })
  arm()
  return handle
}

export function hydrateOnMediaQuery<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  query: string,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const arm = (): void => {
    const matchMediaFn = (globalThis as { matchMedia?: (q: string) => MediaQueryListLike })
      .matchMedia
    if (typeof matchMediaFn !== 'function') {
      trigger()
      return
    }
    const mql = matchMediaFn(query)
    if (mql.matches) {
      trigger()
      return
    }
    const onChange = (e: { matches: boolean }): void => {
      if (!e.matches) return
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', onChange)
      } else {
        mql.removeListener?.(onChange)
      }
      trigger()
    }
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange)
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onChange)
    } else {
      trigger()
    }
  }
  const { handle, trigger } = createHydrator(el, load, init, { rearm: arm })
  arm()
  return handle
}
