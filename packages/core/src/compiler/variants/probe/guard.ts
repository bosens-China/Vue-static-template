import { isRefLikeValue } from '../../../utils/eval/serialize.js'

const MAX_UNWRAP_DEPTH = 16

export type UnwrapResult = { ok: true; value: unknown } | { ok: false }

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
