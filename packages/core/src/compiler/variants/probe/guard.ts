import { extractFreeIdentifiers } from '../../../utils/ast.js'
import { isRefLikeValue } from '../../../utils/eval/serialize.js'
import { WEB_RUNTIME_GLOBALS } from '../../../utils/eval/web-globals.js'

const MAX_UNWRAP_DEPTH = 16

const EXTRA_PROBE_SIDE_EFFECT_GLOBALS = [
  'fetch',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'setImmediate',
  'clearImmediate',
  'queueMicrotask',
  'addEventListener',
  'removeEventListener',
  'dispatchEvent',
  'postMessage',
  'AbortController',
  'MessageChannel',
  'performance',
  'crypto',
] as const

const PROBE_TRAP_GLOBALS: ReadonlyArray<string> = [
  ...WEB_RUNTIME_GLOBALS,
  ...EXTRA_PROBE_SIDE_EFFECT_GLOBALS,
]

export const PROBE_FORBIDDEN_GLOBALS = new Set<string>([...PROBE_TRAP_GLOBALS, 'process'])

export class ProbeAbortError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'ProbeAbortError'
  }
}

export type UnwrapResult = { ok: true; value: unknown } | { ok: false }

export function hasForbiddenGlobalInFnSource(fn: (...args: unknown[]) => unknown): boolean {
  const src = Function.prototype.toString.call(fn).trim()
  if (!src || src.includes('[native code]')) return false
  let ids = extractFreeIdentifiers(`(${src})`)
  if (ids.size === 0) ids = extractFreeIdentifiers(`({ ${src} })`)
  for (const id of ids) {
    if (PROBE_FORBIDDEN_GLOBALS.has(id)) return true
  }
  return false
}

export function unwrapJsonSerializable(
  val: unknown,
  seen: Set<unknown> = new Set(),
  depth = 0,
): UnwrapResult {
  if (depth > MAX_UNWRAP_DEPTH) return { ok: false }
  if (val === null || typeof val === 'boolean' || typeof val === 'string') {
    return { ok: true, value: val }
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? { ok: true, value: val } : { ok: false }
  }
  if (typeof val !== 'object') return { ok: false }

  if (isRefLikeValue(val)) {
    if (seen.has(val)) return { ok: false }
    seen.add(val)
    try {
      return unwrapJsonSerializable((val as { value: unknown }).value, seen, depth + 1)
    } finally {
      seen.delete(val)
    }
  }

  if (seen.has(val)) return { ok: false }
  seen.add(val)
  try {
    if (Array.isArray(val)) {
      const out: unknown[] = []
      for (let i = 0; i < val.length; i++) {
        const item = unwrapJsonSerializable(val[i], seen, depth + 1)
        if (!item.ok) return { ok: false }
        out.push(item.value)
      }
      return { ok: true, value: out }
    }

    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) return { ok: false }

    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) return { ok: false }
      const prop = unwrapJsonSerializable(v, seen, depth + 1)
      if (!prop.ok) return { ok: false }
      out[k] = prop.value
    }
    return { ok: true, value: out }
  } finally {
    seen.delete(val)
  }
}

export function unwrapTopLevelBinding(val: unknown): UnwrapResult {
  if (val === undefined || typeof val === 'function') return { ok: false }
  if (isRefLikeValue(val)) return unwrapJsonSerializable(val)

  if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) return { ok: false }
    const entries = Object.entries(val as Record<string, unknown>)
    const out: Record<string, unknown> = {}
    let stateKeyCount = 0
    for (const [k, v] of entries) {
      if (typeof v === 'function') continue
      const unwrapped = unwrapJsonSerializable(v)
      if (!unwrapped.ok) return { ok: false }
      out[k] = unwrapped.value
      stateKeyCount++
    }
    if (entries.length > 0 && stateKeyCount === 0) return { ok: false }
    return { ok: true, value: out }
  }

  return unwrapJsonSerializable(val)
}

export function runInProbeGuard<T>(run: () => T): T {
  const globalObj = globalThis as Record<string, unknown>
  const saved: Array<[string, PropertyDescriptor | undefined]> = []

  try {
    for (const name of PROBE_TRAP_GLOBALS) {
      let desc: PropertyDescriptor | undefined
      try {
        desc = Object.getOwnPropertyDescriptor(globalObj, name)
      } catch {
        continue
      }
      if (desc && !desc.configurable) continue
      try {
        Object.defineProperty(globalObj, name, {
          get() {
            throw new ProbeAbortError(`Blocked browser global \`${name}\` during composable probe`)
          },
          configurable: true,
        })
        saved.push([name, desc])
      } catch {
        // Skip host globals that reject redefinition
      }
    }
    return run()
  } finally {
    for (let i = saved.length - 1; i >= 0; i--) {
      const [name, desc] = saved[i]!
      try {
        if (desc) Object.defineProperty(globalObj, name, desc)
        else delete globalObj[name]
      } catch {
        // Ignore host global cleanup edge cases
      }
    }
  }
}
