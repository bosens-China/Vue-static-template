/**
 * Serialize a compile-time static value into a valid JavaScript expression string
 * for browser runtime code generation. Supports JSON primitives, special numbers
 * (`NaN`, `Infinity`, `-Infinity`, `-0`), `undefined`, `Set`, `Map`, `RegExp`,
 * arrays, and plain objects. Returns `null` for non-serializable values
 * (functions, symbols, bigints, circular references, or arbitrary class instances).
 */
export function isRefLikeValue(val: unknown): boolean {
  return (
    typeof val === 'object' && val !== null && (val as { __v_isRef?: unknown }).__v_isRef === true
  )
}

export function containsRefValue(val: unknown, seen: Set<unknown> = new Set()): boolean {
  if (typeof val !== 'object' || val === null) return false
  if (isRefLikeValue(val)) return true
  if (seen.has(val)) return false
  seen.add(val)
  try {
    if (Array.isArray(val)) return val.some((item) => containsRefValue(item, seen))
    if (val instanceof Set) {
      for (const item of val) {
        if (containsRefValue(item, seen)) return true
      }
      return false
    }
    if (val instanceof Map) {
      for (const [k, v] of val) {
        if (containsRefValue(k, seen) || containsRefValue(v, seen)) return true
      }
      return false
    }
    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) return false
    return Object.values(val as Record<string, unknown>).some((item) =>
      containsRefValue(item, seen),
    )
  } finally {
    seen.delete(val)
  }
}

function serializeObjectKey(key: string): string {
  return key === '__proto__' ? '["__proto__"]' : JSON.stringify(key)
}

export function trySerializeStaticJsValue(
  val: unknown,
  seen: Set<unknown> = new Set(),
): string | null {
  if (val === undefined) return 'undefined'
  if (val === null || typeof val === 'boolean' || typeof val === 'string') {
    return JSON.stringify(val)
  }
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN'
    if (val === Infinity) return 'Infinity'
    if (val === -Infinity) return '-Infinity'
    if (Object.is(val, -0)) return '-0'
    return JSON.stringify(val)
  }
  if (typeof val !== 'object') {
    return null
  }
  if (isRefLikeValue(val)) return null
  if (seen.has(val)) return null

  if (val instanceof RegExp) {
    return val.flags
      ? `new RegExp(${JSON.stringify(val.source)}, ${JSON.stringify(val.flags)})`
      : `new RegExp(${JSON.stringify(val.source)})`
  }

  seen.add(val)
  try {
    if (val instanceof Set) {
      if (val.size === 0) return 'new Set()'
      const items: string[] = []
      for (const item of val) {
        const serialized = trySerializeStaticJsValue(item, seen)
        if (serialized === null) return null
        items.push(serialized)
      }
      return `new Set([${items.join(',')}])`
    }

    if (val instanceof Map) {
      if (val.size === 0) return 'new Map()'
      const entries: string[] = []
      for (const [k, v] of val) {
        const sk = trySerializeStaticJsValue(k, seen)
        const sv = trySerializeStaticJsValue(v, seen)
        if (sk === null || sv === null) return null
        entries.push(`[${sk},${sv}]`)
      }
      return `new Map([${entries.join(',')}])`
    }

    if (Array.isArray(val)) {
      const items: string[] = []
      for (let i = 0; i < val.length; i++) {
        const serialized = trySerializeStaticJsValue(val[i], seen)
        if (serialized === null) return null
        items.push(serialized)
      }
      return `[${items.join(',')}]`
    }

    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) {
      return null
    }

    const props: string[] = []
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue
      const serialized = trySerializeStaticJsValue(v, seen)
      if (serialized === null) return null
      props.push(`${serializeObjectKey(k)}:${serialized}`)
    }
    return `{${props.join(',')}}`
  } finally {
    seen.delete(val)
  }
}

function serializePartialJsValue(val: unknown, seen: Set<unknown> = new Set()): string | null {
  const exact = trySerializeStaticJsValue(val, seen)
  if (exact !== null) return exact
  if (typeof val !== 'object' || val === null) return null
  if (isRefLikeValue(val) || seen.has(val)) return null

  seen.add(val)
  try {
    if (val instanceof Set) {
      const items: string[] = []
      for (const item of val) {
        const serialized = serializePartialJsValue(item, seen)
        if (serialized !== null) items.push(serialized)
      }
      return items.length === 0 ? 'new Set()' : `new Set([${items.join(',')}])`
    }

    if (val instanceof Map) {
      const entries: string[] = []
      for (const [k, v] of val) {
        const sk = serializePartialJsValue(k, seen)
        const sv = serializePartialJsValue(v, seen)
        if (sk !== null && sv !== null) entries.push(`[${sk},${sv}]`)
      }
      return entries.length === 0 ? 'new Map()' : `new Map([${entries.join(',')}])`
    }

    if (Array.isArray(val)) {
      const items = val.map((item) => serializePartialJsValue(item, seen) ?? 'undefined')
      return `[${items.join(',')}]`
    }

    const proto = Object.getPrototypeOf(val)
    if (proto !== Object.prototype && proto !== null) {
      if (typeof (val as { toJSON?: unknown }).toJSON === 'function') {
        try {
          return JSON.stringify(val) ?? null
        } catch {
          return null
        }
      }
      return null
    }

    const props: string[] = []
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue
      const serialized = serializePartialJsValue(v, seen)
      if (serialized === null) continue
      props.push(`${serializeObjectKey(k)}:${serialized}`)
    }
    return `{${props.join(',')}}`
  } finally {
    seen.delete(val)
  }
}

export function serializeStaticValue(val: unknown, wrapForMemberAccess = false): string {
  const serialized = trySerializeStaticJsValue(val) ?? serializePartialJsValue(val) ?? 'undefined'
  if (wrapForMemberAccess) {
    if (typeof val === 'number') {
      return `(${serialized})`
    }
    if (
      typeof val === 'object' &&
      val !== null &&
      !Array.isArray(val) &&
      serialized !== 'undefined'
    ) {
      return `(${serialized})`
    }
  }
  return serialized
}
