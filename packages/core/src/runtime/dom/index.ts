export interface ReconcileFragmentLike {
  appendChild: (node: ReconcileNodeLike) => unknown
}

export interface FocusableElementLike {
  focus?: () => void
  selectionStart?: number | null
  selectionEnd?: number | null
  setSelectionRange?: (start: number, end: number) => void
}

export interface ReconcileDocumentLike {
  activeElement?: FocusableElementLike | null
  createDocumentFragment: () => ReconcileFragmentLike
}

export interface ReconcileParentLike {
  insertBefore?: (node: ReconcileNodeLike, child: ReconcileNodeLike | null) => unknown
  removeChild: (node: ReconcileNodeLike) => unknown
  replaceChildren?: (...nodes: unknown[]) => void
}

export interface ReconcileNodeLike {
  nodeType: number
  tagName?: string
  ownerDocument?: ReconcileDocumentLike | null
  parentNode: ReconcileParentLike | null
  nextSibling: ReconcileNodeLike | null
  childNodes?: ArrayLike<ReconcileNodeLike>
  children?: ArrayLike<ReconcileNodeLike>
  contains?: (other: unknown) => boolean
  getAttribute?: (name: string) => string | null
  replaceChildren?: (...nodes: unknown[]) => void
  __isAnchor?: boolean
  __vn?: ReconcileNodeLike[]
}

export interface ReconcileRowRecord<V = unknown, K = unknown> {
  nodes: ReconcileNodeLike[]
  update: (value: V, index: number, key: K) => void
  stop?: () => void
}

export interface ReconcileKeyedState<V = unknown, K = unknown> {
  hydrated: boolean
  map: Map<unknown, ReconcileRowRecord<V, K>>
}

function resolveDocument(host: ReconcileNodeLike): ReconcileDocumentLike | null {
  if (host.ownerDocument) return host.ownerDocument
  return (globalThis as { document?: ReconcileDocumentLike }).document ?? null
}

function readAnchorNodes(host: ReconcileNodeLike): ReconcileNodeLike[] {
  if (host.__vn) return [...host.__vn]
  const out: ReconcileNodeLike[] = []
  let rem = Number(host.getAttribute?.('data-vn') || 0)
  let cur = host.nextSibling
  while (rem > 0 && cur) {
    const next = cur.nextSibling
    if (cur.nodeType === 1) {
      out.push(cur)
      rem--
    }
    cur = next
  }
  return out
}

function resolveUniqueKey(
  rawKey: unknown,
  seen: Set<unknown>,
  dupCounter: { count: number },
): unknown {
  if (!seen.has(rawKey)) {
    seen.add(rawKey)
    return rawKey
  }
  console.warn('[vue-static] Duplicate v-for :key detected:', rawKey)
  dupCounter.count++
  return `__vst_dup_${dupCounter.count}_${String(rawKey)}`
}

/* @__NO_SIDE_EFFECTS__ */
export function reconcileKeyed<V = unknown, K = unknown>(
  host: ReconcileNodeLike,
  state: ReconcileKeyedState<V, K>,
  entries: ReadonlyArray<readonly [V, number, K]>,
  getKey: (value: V, index: number, key: K) => unknown,
  createRow: (value: V, index: number, key: K) => ReconcileRowRecord<V, K>,
  hydrateRow:
    | ((slice: ReconcileNodeLike[], value: V, index: number, key: K) => ReconcileRowRecord<V, K>)
    | null,
  nodesPerRow: number,
  skipInitialDom: boolean,
): void {
  const doc = resolveDocument(host)
  const isAnchor = host.tagName === 'TEMPLATE' || Boolean(host.__isAnchor)
  if (!state.hydrated) {
    state.hydrated = true
    const existing = isAnchor ? readAnchorNodes(host) : Array.from(host.children ?? [])
    if (
      hydrateRow &&
      nodesPerRow > 0 &&
      existing.length > 0 &&
      existing.length === entries.length * nodesPerRow
    ) {
      const seen = new Set<unknown>()
      const dup = { count: 0 }
      for (let i = 0; i < entries.length; i++) {
        const [v, idx, k] = entries[i]!
        const mapKey = resolveUniqueKey(getKey(v, idx, k), seen, dup)
        const slice = existing.slice(i * nodesPerRow, (i + 1) * nodesPerRow)
        state.map.set(mapKey, hydrateRow(slice, v, idx, k))
      }
      if (isAnchor) host.__vn = existing
      return
    }
    const toClear = isAnchor ? existing : Array.from(host.childNodes ?? host.children ?? [])
    if (skipInitialDom && entries.length === 0 && toClear.length === 0) return
    if (toClear.length > 0) {
      for (const n of toClear) n.parentNode?.removeChild(n)
      if (isAnchor) {
        host.__vn = []
      } else if (!toClear[0]?.parentNode && host.replaceChildren && doc) {
        if ((host.childNodes?.length ?? host.children?.length ?? 0) > 0) {
          host.replaceChildren(doc.createDocumentFragment())
        }
      }
    }
  }

  const oldIndexByKey = new Map<unknown, number>()
  let oldIdx = 0
  for (const k of state.map.keys()) oldIndexByKey.set(k, oldIdx++)

  const nextMap = new Map<unknown, ReconcileRowRecord<V, K>>()
  const nextList: Array<{ rec: ReconcileRowRecord<V, K>; oldPos: number }> = []
  const seenKeys = new Set<unknown>()
  const dupSeq = { count: 0 }

  for (let i = 0; i < entries.length; i++) {
    const [v, idx, k] = entries[i]!
    const mapKey = resolveUniqueKey(getKey(v, idx, k), seenKeys, dupSeq)
    let rec = state.map.get(mapKey)
    let oldPos = -1
    if (rec) {
      oldPos = oldIndexByKey.get(mapKey) ?? -1
      rec.update(v, idx, k)
    } else {
      rec = createRow(v, idx, k)
    }
    nextMap.set(mapKey, rec)
    nextList.push({ rec, oldPos })
  }

  let endAnchor: ReconcileNodeLike | null = null
  if (isAnchor) {
    const prevNodes = host.__vn
    if (prevNodes && prevNodes.length > 0) {
      endAnchor = prevNodes[prevNodes.length - 1]!.nextSibling
    } else {
      endAnchor = host.nextSibling
    }
  }

  for (const [oldKey, oldRec] of state.map) {
    if (!nextMap.has(oldKey)) {
      if (isAnchor && endAnchor && oldRec.nodes.includes(endAnchor)) {
        endAnchor = oldRec.nodes[oldRec.nodes.length - 1]!.nextSibling
      }
      oldRec.stop?.()
      for (const n of oldRec.nodes) n.parentNode?.removeChild(n)
    }
  }

  state.map = nextMap
  const parent: ReconcileParentLike | null = isAnchor
    ? host.parentNode
    : (host as unknown as ReconcileParentLike)
  if (!parent) return
  if (!parent.insertBefore) {
    if (!doc) return
    const frag = doc.createDocumentFragment()
    for (const item of nextList) {
      for (const n of item.rec.nodes) frag.appendChild(n)
    }
    parent.replaceChildren?.(frag)
    return
  }

  const lisSet = new Set<number>()
  const tails: number[] = []
  const prev = new Array<number>(nextList.length).fill(-1)
  for (let i = 0; i < nextList.length; i++) {
    const pos = nextList[i]!.oldPos
    if (pos < 0) continue
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (nextList[tails[mid]!]!.oldPos < pos) lo = mid + 1
      else hi = mid
    }
    if (lo > 0) prev[i] = tails[lo - 1]!
    tails[lo] = i
  }
  if (tails.length > 0) {
    let cur = tails[tails.length - 1]!
    while (cur >= 0) {
      lisSet.add(cur)
      cur = prev[cur]!
    }
  }

  let cursor: ReconcileNodeLike | null = isAnchor ? endAnchor : null
  for (let i = nextList.length - 1; i >= 0; i--) {
    const { rec, oldPos } = nextList[i]!
    const rowNodes = rec.nodes
    if (rowNodes.length === 0) continue
    if (oldPos < 0 || !lisSet.has(i)) {
      const active = doc?.activeElement ?? null
      const selStart =
        active && typeof active.selectionStart === 'number' ? active.selectionStart : null
      const selEnd = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null
      let movedFocused = false
      for (let j = rowNodes.length - 1; j >= 0; j--) {
        const n = rowNodes[j]!
        if (active && (n === (active as unknown) || n.contains?.(active))) movedFocused = true
        if (n.nextSibling !== cursor || n.parentNode !== parent) {
          parent.insertBefore(n, cursor)
        }
        cursor = n
      }
      if (movedFocused && active && (doc?.activeElement as unknown) !== active) {
        active.focus?.()
        if (selStart !== null && selEnd !== null) active.setSelectionRange?.(selStart, selEnd)
      }
    } else {
      cursor = rowNodes[0]!
    }
  }
  if (isAnchor) host.__vn = nextList.flatMap((x) => x.rec.nodes)
}

/* @__NO_SIDE_EFFECTS__ */
export function toClass(val: unknown): string {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(toClass).filter(Boolean).join(' ')
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .filter(([, v]) => Boolean(v))
      .map(([k]) => k)
      .join(' ')
  }
  return ''
}

/* @__NO_SIDE_EFFECTS__ */
export function toStyle(val: unknown): string {
  if (!val) return ''
  if (typeof val === 'string') return val
  if (Array.isArray(val)) return val.map(toStyle).filter(Boolean).join('; ')
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .filter(([, v]) => v != null && v !== '' && v !== false)
      .map(
        ([k, v]) =>
          `${k.startsWith('--') ? k : k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: ${v}`,
      )
      .join('; ')
  }
  return ''
}
