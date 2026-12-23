export interface ChildUpdateHandle {
  update?: (patch: Record<string, unknown>) => void
}

export interface LazyHydrationHandle {
  update: (patch: Record<string, unknown>) => void
}

export interface HydrateVisibleInit {
  root?: unknown
  rootMargin?: string
  threshold?: number | number[]
}

interface HydrateElementLike {
  style?: { display?: string }
  children?: ArrayLike<HydrateElementLike>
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

const NOOP_HANDLE: LazyHydrationHandle = {
  update() {},
}

function reportHydrateError(err: unknown): void {
  console.error('[vue-static] Failed to hydrate async component:', err)
  const report = (globalThis as { reportError?: (error: unknown) => void }).reportError
  if (typeof report === 'function') report(err)
}

function createHydrator<M, E>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  onSettled?: () => void,
): { handle: LazyHydrationHandle; trigger: () => void } {
  let triggered = false
  let inner: ChildUpdateHandle | void
  const handle: LazyHydrationHandle = {
    update(patch) {
      inner?.update?.(patch)
    },
  }
  const trigger = (): void => {
    if (triggered) return
    triggered = true
    try {
      Promise.resolve(load())
        .then((mod) => {
          inner = init(mod, el)
        })
        .catch(reportHydrateError)
        .then(onSettled)
    } catch (err) {
      reportHydrateError(err)
      onSettled?.()
    }
  }
  return { handle, trigger }
}

function collectVisibleTargets(el: unknown): unknown[] {
  const out: unknown[] = []
  const pushOne = (item: unknown): void => {
    if (!item) return
    const elem = item as HydrateElementLike
    if (elem.style?.display === 'contents' && elem.children && elem.children.length > 0) {
      for (let i = 0; i < elem.children.length; i++) {
        if (elem.children[i]) out.push(elem.children[i])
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

export function hydrateOnVisible<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  opts?: HydrateVisibleInit,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const targets = collectVisibleTargets(el)
  if (targets.length === 0) return NOOP_HANDLE
  const { handle, trigger } = createHydrator(el, load, init)
  const IO = (globalThis as { IntersectionObserver?: IntersectionObserverCtor })
    .IntersectionObserver
  if (typeof IO !== 'function') {
    trigger()
    return handle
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
  for (const target of targets) {
    io.observe(target)
  }
  return handle
}

export function hydrateOnIdle<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  maxTimeout?: number,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const { handle, trigger } = createHydrator(el, load, init)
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
  return handle
}

interface HeldEvent {
  type: string
  target: { dispatchEvent: (event: HeldEvent) => boolean } | null
  preventDefault: () => void
  stopImmediatePropagation: () => void
}

interface InteractionTarget {
  addEventListener: (type: string, fn: (e: HeldEvent) => void, opts: { capture: boolean }) => void
  removeEventListener: (
    type: string,
    fn: (e: HeldEvent) => void,
    opts: { capture: boolean },
  ) => void
}

/**
 * Hold matching events until the component is ready, then replay them in order. Clicks also hold
 * their default action, otherwise a link or checkbox would act before its handler and again on replay.
 */
export function hydrateOnInteraction<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  events: readonly string[],
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const host = el as unknown as InteractionTarget
  const held: Array<[HeldEvent, HeldEvent['target']]> = []
  const { handle, trigger } = createHydrator(el, load, init, () => {
    for (const type of events) host.removeEventListener(type, hold, { capture: true })
    for (const [e, target] of held.splice(0)) {
      const EventCtor = e.constructor as new (type: string, init: HeldEvent) => HeldEvent
      target?.dispatchEvent(new EventCtor(e.type, e))
    }
  })
  function hold(e: HeldEvent): void {
    e.stopImmediatePropagation()
    if (e.type === 'click') e.preventDefault()
    held.push([e, e.target])
    trigger()
  }
  for (const type of events) host.addEventListener(type, hold, { capture: true })
  return handle
}

export function hydrateOnMediaQuery<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  query: string,
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const { handle, trigger } = createHydrator(el, load, init)
  const matchMediaFn = (globalThis as { matchMedia?: (q: string) => MediaQueryListLike }).matchMedia
  if (typeof matchMediaFn !== 'function') {
    trigger()
    return handle
  }
  const mql = matchMediaFn(query)
  if (mql.matches) {
    trigger()
    return handle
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
  return handle
}
