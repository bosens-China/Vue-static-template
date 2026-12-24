import type { VueStaticCompileError } from '../../types.js'
import { extractFreeIdentifiers } from '../ast.js'

const CORE_BROWSER_TRAP_GLOBALS = [
  'window',
  'self',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'cookieStore',
  'screen',
  'visualViewport',
  'customElements',
  'speechSynthesis',
  'matchMedia',
  'getComputedStyle',
  'getSelection',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
  'PerformanceObserver',
  'ReportingObserver',
  'HTMLElement',
  'SVGElement',
  'MathMLElement',
  'Element',
  'Node',
  'NodeList',
  'HTMLCollection',
  'Document',
  'DocumentFragment',
  'ShadowRoot',
  'Window',
  'Navigator',
  'Location',
  'History',
  'Storage',
  'DOMParser',
  'XMLSerializer',
  'XMLHttpRequest',
  'Audio',
  'Image',
  'AudioContext',
  'OfflineAudioContext',
  'MediaQueryList',
  'CSS',
  'CSSStyleSheet',
  'Range',
  'Selection',
  'TreeWalker',
  'NodeIterator',
  'Notification',
  'FileReader',
  'ServiceWorker',
  'SharedWorker',
  'innerWidth',
  'innerHeight',
  'outerWidth',
  'outerHeight',
  'scrollX',
  'scrollY',
  'pageXOffset',
  'pageYOffset',
  'screenX',
  'screenY',
  'screenLeft',
  'screenTop',
  'devicePixelRatio',
  'opener',
  'parent',
  'top',
  'frames',
  'frameElement',
  'alert',
  'confirm',
  'prompt',
  'print',
  'scroll',
  'scrollTo',
  'scrollBy',
  'fetch',
] as const

export const WEB_RUNTIME_GLOBALS = new Set<string>([
  ...CORE_BROWSER_TRAP_GLOBALS,
  'Event',
  'CustomEvent',
  'UIEvent',
  'MouseEvent',
  'PointerEvent',
  'KeyboardEvent',
  'FocusEvent',
  'InputEvent',
  'TouchEvent',
  'WheelEvent',
  'DragEvent',
  'ClipboardEvent',
  'AnimationEvent',
  'TransitionEvent',
  'HashChangeEvent',
  'PopStateEvent',
  'StorageEvent',
  'WebSocket',
  'EventSource',
  'BroadcastChannel',
  'Worker',
])

export class WebGlobalAccessError extends Error {
  readonly globalName: string

  constructor(globalName: string) {
    super(`Cannot access browser global \`${globalName}\` during compile-time static evaluation`)
    this.name = 'WebGlobalAccessError'
    this.globalName = globalName
  }
}

const WEB_GLOBAL_COMPILE_ERRORS = new WeakSet<object>()
const CALLABLE_FREE_IDS_CACHE = new WeakMap<(...args: unknown[]) => unknown, Set<string>>()
const PURE_STATIC_CALLABLES = new WeakSet<object>()

export function markPureStaticCallable<T extends (...args: never[]) => unknown>(fn: T): T {
  PURE_STATIC_CALLABLES.add(fn)
  return fn
}

export function markWebGlobalCompileError(err: VueStaticCompileError): void {
  WEB_GLOBAL_COMPILE_ERRORS.add(err)
}

export function isWebGlobalAccessError(err: unknown): err is WebGlobalAccessError {
  return err instanceof WebGlobalAccessError
}

export function isWebGlobalCompileError(err: unknown): boolean {
  return (
    err instanceof WebGlobalAccessError ||
    (typeof err === 'object' && err !== null && WEB_GLOBAL_COMPILE_ERRORS.has(err))
  )
}

function extractCallableFreeIds(fn: (...args: unknown[]) => unknown): Set<string> {
  const cached = CALLABLE_FREE_IDS_CACHE.get(fn)
  if (cached) return cached
  const src = Function.prototype.toString.call(fn).trim()
  let ids: Set<string>
  if (!src || src.includes('[native code]')) {
    ids = new Set()
  } else {
    const direct = extractFreeIdentifiers(`(${src})`)
    ids = direct.size > 0 ? direct : extractFreeIdentifiers(`({ ${src} })`)
  }
  CALLABLE_FREE_IDS_CACHE.set(fn, ids)
  return ids
}

function collectTrapPlan(
  freeIds: ReadonlySet<string>,
  scope: Record<string, unknown>,
): { trapNames: Set<string>; directOrFnHits: Set<string>; hasGlobalThisAccess: boolean } {
  const trapNames = new Set<string>()
  const directOrFnHits = new Set<string>()
  let hasCallableInScope = false
  let hasGlobalThisAccess = false
  const visited = new Set<unknown>()

  const inspectVal = (val: unknown): void => {
    if (!val || visited.has(val)) return
    if (typeof val === 'function') {
      if (PURE_STATIC_CALLABLES.has(val)) return
      hasCallableInScope = true
      visited.add(val)
      for (const id of extractCallableFreeIds(val as (...args: unknown[]) => unknown)) {
        if (id === 'globalThis' && !(id in scope)) {
          hasGlobalThisAccess = true
        } else if (!(id in scope) && WEB_RUNTIME_GLOBALS.has(id)) {
          trapNames.add(id)
          directOrFnHits.add(id)
        } else if (id in scope) {
          inspectVal(scope[id])
        }
      }
      return
    }
    if (typeof val === 'object' && !Array.isArray(val)) {
      visited.add(val)
      for (const entry of Object.values(val as Record<string, unknown>)) {
        if (typeof entry === 'function') inspectVal(entry)
      }
    }
  }

  for (const id of freeIds) {
    if (id === 'globalThis' && !(id in scope)) {
      hasGlobalThisAccess = true
    } else if (!(id in scope) && WEB_RUNTIME_GLOBALS.has(id)) {
      trapNames.add(id)
      directOrFnHits.add(id)
    } else if (id in scope) {
      inspectVal(scope[id])
    }
  }

  if (hasCallableInScope || hasGlobalThisAccess) {
    for (const g of CORE_BROWSER_TRAP_GLOBALS) {
      if (!(g in scope)) trapNames.add(g)
    }
  }
  return { trapNames, directOrFnHits, hasGlobalThisAccess }
}

function readDescriptorSafe(
  globalObj: Record<string, unknown>,
  name: string,
): { ok: true; desc: PropertyDescriptor | undefined } | { ok: false } {
  try {
    return { ok: true, desc: Object.getOwnPropertyDescriptor(globalObj, name) }
  } catch {
    return { ok: false }
  }
}

export function evaluateWithWebGlobalTrap(
  jsExpr: string,
  scope: Record<string, unknown>,
  freeIds: ReadonlySet<string>,
): unknown {
  const { trapNames, directOrFnHits, hasGlobalThisAccess } = collectTrapPlan(freeIds, scope)
  const keys = Object.keys(scope)
  const values = keys.map((k) => scope[k])
  const runFn = (): unknown => {
    try {
      const fn = new Function(...keys, `"use strict"; return (${jsExpr});`) as (
        ...args: unknown[]
      ) => unknown
      return fn(...values)
    } catch (err) {
      if (err instanceof ReferenceError) {
        const tokens = err.message.match(/[A-Za-z_$][\w$]*/g) ?? []
        for (const tok of tokens) {
          if (WEB_RUNTIME_GLOBALS.has(tok)) {
            throw new WebGlobalAccessError(tok)
          }
        }
      }
      throw err
    }
  }

  if (trapNames.size === 0) {
    return runFn()
  }

  const globalObj = globalThis as Record<string, unknown>
  const preRead: Array<[string, PropertyDescriptor | undefined]> = []
  const nonConfigurable = new Set<string>()
  for (const name of trapNames) {
    const res = readDescriptorSafe(globalObj, name)
    if (!res.ok || (res.desc && !res.desc.configurable)) {
      nonConfigurable.add(name)
    } else if (res.desc !== undefined || directOrFnHits.has(name) || hasGlobalThisAccess) {
      preRead.push([name, res.desc])
    }
  }

  for (const hit of directOrFnHits) {
    if (nonConfigurable.has(hit)) {
      throw new WebGlobalAccessError(hit)
    }
  }

  if (preRead.length === 0) {
    return runFn()
  }

  const savedDescriptors: Array<[string, PropertyDescriptor | undefined]> = []
  try {
    for (const [name, desc] of preRead) {
      try {
        Object.defineProperty(globalObj, name, {
          get() {
            throw new WebGlobalAccessError(name)
          },
          configurable: true,
        })
        savedDescriptors.push([name, desc])
      } catch {
        if (directOrFnHits.has(name)) {
          throw new WebGlobalAccessError(name)
        }
      }
    }
    return runFn()
  } finally {
    for (let i = savedDescriptors.length - 1; i >= 0; i--) {
      const [name, desc] = savedDescriptors[i]!
      try {
        if (desc) {
          Object.defineProperty(globalObj, name, desc)
        } else {
          delete globalObj[name]
        }
      } catch {
        // Ignore non-restorable host global edge cases
      }
    }
  }
}
