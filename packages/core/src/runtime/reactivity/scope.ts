import { runUntracked } from './dep.js'

type RegisterCleanup = (cleanupFn: () => void) => void

export interface InternalEffectScope {
  readonly active: boolean
  run<T>(fn: () => T): T | undefined
  stop(): void
}

interface ScopeNode extends InternalEffectScope {
  c: Set<() => void> | null
  readonly s: Set<ScopeNode>
  p: ScopeNode | null
}

let activeScope: ScopeNode | null = null
let activeWatcherCleanup: RegisterCleanup | null = null

export function getActiveWatcherCleanup(): RegisterCleanup | null {
  return activeWatcherCleanup
}

export function withWatcherCleanup<T>(cleanup: RegisterCleanup | null, fn: () => T): T {
  const prev = activeWatcherCleanup
  activeWatcherCleanup = cleanup
  try {
    return fn()
  } finally {
    activeWatcherCleanup = prev
  }
}

export function swapActiveScope(next: ScopeNode | null): ScopeNode | null {
  const prev = activeScope
  activeScope = next
  return prev
}

export function onInternalScopeDispose(fn: () => void): void {
  activeScope?.c?.add(fn)
}

export function recordScopeStop(stop: () => void): () => void {
  const c = activeScope?.c
  if (!c) return stop
  const w = (): void => {
    c.delete(w)
    stop()
  }
  c.add(w)
  return w
}

/* @__NO_SIDE_EFFECTS__ */
export function _createScope(detached = false): InternalEffectScope {
  const children = new Set<ScopeNode>()
  const scope: ScopeNode = {
    get active(): boolean {
      return scope.c !== null
    },
    c: new Set<() => void>(),
    s: children,
    p: null,
    run<T>(fn: () => T): T | undefined {
      if (!scope.c) return undefined
      const prev = swapActiveScope(scope)
      try {
        // Setup owns its reads and cleanups; an enclosing effect or watcher must not adopt them.
        return withWatcherCleanup(null, () => runUntracked(fn))
      } finally {
        swapActiveScope(prev)
      }
    },
    stop(): void {
      const fns = scope.c
      if (!fns) return
      scope.c = null
      if (scope.p) {
        scope.p.s.delete(scope)
        scope.p = null
      }
      const list = [...fns]
      fns.clear()
      const nested = [...children]
      children.clear()
      let hasError = false
      let firstError: unknown
      const runOne = (fn: () => void): void => {
        try {
          fn()
        } catch (err) {
          if (!hasError) {
            hasError = true
            firstError = err
          }
        }
      }
      for (const fn of list) runOne(fn)
      for (const child of nested) {
        child.p = null
        runOne(child.stop)
      }
      if (hasError) throw firstError
    },
  }

  if (!detached && activeScope?.c) {
    scope.p = activeScope
    activeScope.s.add(scope)
  }

  return scope
}
