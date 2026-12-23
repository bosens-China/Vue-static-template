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
  bubbles?: boolean
  cancelable?: boolean
  composed?: boolean
  target: { dispatchEvent: (event: HeldEvent) => boolean } | null
  preventDefault: () => void
  stopImmediatePropagation: () => void
}

interface SelectOptionLike {
  selected: boolean
}

interface FormControlLike {
  tagName?: string
  type?: string
  value?: string
  checked?: boolean
  options?: ArrayLike<SelectOptionLike>
}

interface SavedControlState {
  kind: 'checked' | 'value' | 'select'
  checked?: boolean
  value?: string
  selected?: boolean[]
}

interface InteractionTarget {
  addEventListener: (type: string, fn: (e: HeldEvent) => void, opts: { capture: boolean }) => void
  removeEventListener: (
    type: string,
    fn: (e: HeldEvent) => void,
    opts: { capture: boolean },
  ) => void
}

function captureControlStates(
  held: ReadonlyArray<[HeldEvent, HeldEvent['target']]>,
): Map<FormControlLike, SavedControlState> {
  const saved = new Map<FormControlLike, SavedControlState>()
  for (const [e, target] of held) {
    if ((e.type !== 'input' && e.type !== 'change') || !target) continue
    const ctrl = target as unknown as FormControlLike
    if (saved.has(ctrl) || typeof ctrl.tagName !== 'string') continue
    const tag = ctrl.tagName.toUpperCase()
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') continue
    const inputType = typeof ctrl.type === 'string' ? ctrl.type.toLowerCase() : ''
    if (tag === 'INPUT' && inputType === 'file') continue
    if (tag === 'INPUT' && (inputType === 'checkbox' || inputType === 'radio')) {
      if (typeof ctrl.checked === 'boolean') {
        saved.set(ctrl, { kind: 'checked', checked: ctrl.checked })
      }
    } else if (tag === 'SELECT' && ctrl.options && typeof ctrl.options.length === 'number') {
      const selected: boolean[] = []
      for (let i = 0; i < ctrl.options.length; i++) {
        selected.push(Boolean(ctrl.options[i]?.selected))
      }
      saved.set(ctrl, { kind: 'select', selected })
    } else if (typeof ctrl.value === 'string') {
      saved.set(ctrl, { kind: 'value', value: ctrl.value })
    }
  }
  return saved
}

function restoreControlStates(saved: Map<FormControlLike, SavedControlState>): void {
  for (const [ctrl, state] of saved) {
    if (state.kind === 'checked' && state.checked !== undefined && ctrl.checked !== state.checked) {
      ctrl.checked = state.checked
    } else if (state.kind === 'select' && state.selected && ctrl.options) {
      const len = Math.min(state.selected.length, ctrl.options.length)
      for (let i = 0; i < len; i++) {
        const opt = ctrl.options[i]
        const want = state.selected[i]!
        if (opt && opt.selected !== want) opt.selected = want
      }
    } else if (state.kind === 'value' && state.value !== undefined && ctrl.value !== state.value) {
      ctrl.value = state.value
    }
  }
}

function cloneHeldEvent(e: HeldEvent): HeldEvent {
  try {
    const EventCtor = e.constructor as new (type: string, init: HeldEvent) => HeldEvent
    return new EventCtor(e.type, e)
  } catch {
    return new Event(e.type, {
      bubbles: e.bubbles,
      cancelable: e.cancelable,
      composed: e.composed,
    }) as unknown as HeldEvent
  }
}

/**
 * Hold matching events until the component is ready, then replay them in order. Clicks and form
 * submits also hold their default action and deduplicate rapid in-flight repeats on the same
 * target; form control values are preserved across initial render before replaying input/change.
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
  const runInit = (mod: M, hostEl: E): ChildUpdateHandle | void => {
    const saved = captureControlStates(held)
    try {
      return init(mod, hostEl)
    } finally {
      restoreControlStates(saved)
    }
  }
  const { handle, trigger } = createHydrator(el, load, runInit, () => {
    for (const type of events) host.removeEventListener(type, hold, { capture: true })
    for (const [e, target] of held.splice(0)) {
      target?.dispatchEvent(cloneHeldEvent(e))
    }
  })
  function hold(e: HeldEvent): void {
    e.stopImmediatePropagation()
    const isAction = e.type === 'click' || e.type === 'submit'
    if (isAction) e.preventDefault()
    const isDuplicate =
      isAction && held.some(([prev, prevTarget]) => prev.type === e.type && prevTarget === e.target)
    if (!isDuplicate) held.push([e, e.target])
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
