export interface ChildUpdateHandle {
  update?: (patch: Record<string, unknown>) => void
}

export interface LazyHydrationHandle {
  update: (patch: Record<string, unknown>) => void
}

export type HydrateOutcome = 'ready' | 'retry' | 'failed'

export interface HydratorHooks {
  /** Re-arm the strategy trigger after a retryable load failure. */
  rearm?: () => void
  onSettled?: (outcome: HydrateOutcome) => void
}

interface HydrateElementLike {
  nodeType?: number
  style?: { display?: string }
  children?: ArrayLike<HydrateElementLike>
}

/** Retryable load failures are re-armed at most this many times before hydration gives up. */
const MAX_HYDRATE_ATTEMPTS = 3

export const NOOP_HANDLE: LazyHydrationHandle = {
  update() {},
}

function reportHydrateError(err: unknown): void {
  console.error('[vue-static] Failed to hydrate async component:', err)
  const report = (globalThis as { reportError?: (error: unknown) => void }).reportError
  if (typeof report === 'function') report(err)
}

export function createHydrator<M, E>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  hooks?: HydratorHooks,
): { handle: LazyHydrationHandle; trigger: () => void } {
  let triggered = false
  let hydrated = false
  let attempts = 0
  let inner: ChildUpdateHandle | void
  let pending: Record<string, unknown> | undefined
  const handle: LazyHydrationHandle = {
    update(patch) {
      if (hydrated) inner?.update?.(patch)
      else pending = pending ? { ...pending, ...patch } : { ...patch }
    },
  }
  const settle = (outcome: HydrateOutcome): void => {
    hooks?.onSettled?.(outcome)
    if (outcome === 'retry') hooks?.rearm?.()
  }
  const fail = (err: unknown, retryable: boolean): void => {
    reportHydrateError(err)
    attempts++
    const outcome: HydrateOutcome =
      retryable && attempts < MAX_HYDRATE_ATTEMPTS ? 'retry' : 'failed'
    if (outcome === 'retry') triggered = false
    settle(outcome)
  }
  const onLoaded = (mod: M): void => {
    try {
      inner = init(mod, el)
    } catch (err) {
      fail(err, false)
      return
    }
    hydrated = true
    const patch = pending
    pending = undefined
    if (patch) {
      try {
        inner?.update?.(patch)
      } catch (err) {
        reportHydrateError(err)
      }
    }
    settle('ready')
  }
  const trigger = (): void => {
    if (triggered) return
    triggered = true
    let loading: Promise<M>
    try {
      loading = Promise.resolve(load())
    } catch (err) {
      fail(err, true)
      return
    }
    loading.then(onLoaded, (err: unknown) => fail(err, true))
  }
  return { handle, trigger }
}

function isDisplayContents(elem: HydrateElementLike): boolean {
  if (elem.style?.display === 'contents') return true
  if (elem.nodeType !== 1) return false
  const gcs = (globalThis as { getComputedStyle?: (target: unknown) => { display?: string } })
    .getComputedStyle
  if (typeof gcs !== 'function') return false
  try {
    return gcs(elem).display === 'contents'
  } catch {
    return false
  }
}

/**
 * Resolve the real boxes a lazy-hydration host is observed or listened on: multi-root arrays are
 * flattened, and `display: contents` hosts (inline or stylesheet) delegate to their children.
 */
export function collectHydrateTargets(el: unknown): unknown[] {
  const out: unknown[] = []
  const visited = new Set<unknown>()
  const pushOne = (item: unknown): void => {
    if (!item || visited.has(item)) return
    visited.add(item)
    const elem = item as HydrateElementLike
    if (elem.children && elem.children.length > 0 && isDisplayContents(elem)) {
      for (let i = 0; i < elem.children.length; i++) {
        if (elem.children[i]) pushOne(elem.children[i])
      }
      return
    }
    out.push(item)
  }
  if (Array.isArray(el)) {
    for (const item of el) pushOne(item)
  } else {
    pushOne(el)
  }
  return out
}
