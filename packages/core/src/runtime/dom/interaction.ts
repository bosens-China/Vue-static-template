import {
  NOOP_HANDLE,
  collectHydrateTargets,
  createHydrator,
  type ChildUpdateHandle,
  type HydrateOutcome,
  type LazyHydrationHandle,
} from './hydrate-core.js'

interface HeldTarget {
  isConnected?: boolean
  dispatchEvent: (event: HeldEvent) => boolean
  submit?: () => void
}

interface HeldEvent {
  type: string
  bubbles?: boolean
  cancelable?: boolean
  composed?: boolean
  defaultPrevented?: boolean
  target: HeldTarget | null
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

type HeldEntry = [HeldEvent, HeldEvent['target']]

function captureControlStates(
  held: ReadonlyArray<HeldEntry>,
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

function isActionEvent(e: HeldEvent): boolean {
  return e.type === 'click' || e.type === 'submit'
}

/**
 * Re-dispatch a held event. Detached targets are skipped. A synthetic `submit` never submits the
 * form natively, so when no listener cancels it the form is submitted explicitly (validation
 * already ran before the original event was held).
 */
function dispatchHeld(e: HeldEvent, target: HeldEvent['target']): void {
  if (!target || target.isConnected === false) return
  const clone = cloneHeldEvent(e)
  target.dispatchEvent(clone)
  if (e.type === 'submit' && !clone.defaultPrevented && typeof target.submit === 'function') {
    target.submit()
  }
}

/**
 * Hold matching events until the component is ready, then replay them in order. Clicks and form
 * submits also hold their default action and deduplicate rapid in-flight repeats on the same
 * target; form control values are preserved across initial render before replaying input/change.
 * Multi-root arrays and `display: contents` hosts listen on their real child boxes. When loading
 * fails, capture listeners stay armed so the next interaction retries; held clicks and submits are
 * released with their native default action instead of being swallowed.
 */
export function hydrateOnInteraction<M, E = unknown>(
  el: E,
  load: () => Promise<M>,
  init: (mod: M, el: E) => ChildUpdateHandle | void,
  events: readonly string[],
): LazyHydrationHandle {
  if (!el) return NOOP_HANDLE
  const targets = collectHydrateTargets(el) as InteractionTarget[]
  if (targets.length === 0) return NOOP_HANDLE
  const held: HeldEntry[] = []
  let releasing = false
  const detach = (): void => {
    for (const target of targets) {
      for (const type of events) target.removeEventListener(type, hold, { capture: true })
    }
  }
  const runInit = (mod: M, hostEl: E): ChildUpdateHandle | void => {
    const saved = captureControlStates(held)
    try {
      return init(mod, hostEl)
    } finally {
      restoreControlStates(saved)
    }
  }
  const onSettled = (outcome: HydrateOutcome): void => {
    const queue = held.splice(0)
    if (outcome !== 'retry') detach()
    if (outcome === 'ready') {
      for (const [e, target] of queue) dispatchHeld(e, target)
      return
    }
    releasing = true
    try {
      for (const [e, target] of queue) {
        if (isActionEvent(e)) dispatchHeld(e, target)
      }
    } finally {
      releasing = false
    }
  }
  const { handle, trigger } = createHydrator(el, load, runInit, { onSettled })
  function hold(e: HeldEvent): void {
    if (releasing) return
    e.stopImmediatePropagation()
    const isAction = isActionEvent(e)
    if (isAction) e.preventDefault()
    const isDuplicate =
      isAction && held.some(([prev, prevTarget]) => prev.type === e.type && prevTarget === e.target)
    if (!isDuplicate) held.push([e, e.target])
    trigger()
  }
  for (const target of targets) {
    for (const type of events) target.addEventListener(type, hold, { capture: true })
  }
  return handle
}
