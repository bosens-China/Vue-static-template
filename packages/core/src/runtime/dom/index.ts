import { disposeDomNodes, removeDomNodes, type DomBlock } from './block.js'

export {
  createDomBlock,
  type DomBlock,
  type DomBlockNodeLike,
  type DomBlockParentLike,
} from './block.js'
export {
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
  type ChildUpdateHandle,
  type HydrateVisibleInit,
  type LazyHydrationHandle,
} from './hydrate.js'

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
  block?: DomBlock<ReconcileNodeLike>
}

export interface ReconcileKeyedState<V = unknown, K = unknown> {
  hydrated: boolean
  map: Map<unknown, ReconcileRowRecord<V, K>>
}

function resolveDocument(host: ReconcileNodeLike): ReconcileDocumentLike | null {
  return host.ownerDocument ?? (globalThis as { document?: ReconcileDocumentLike }).document ?? null
}

function readAnchorNodes(host: ReconcileNodeLike): ReconcileNodeLike[] {
  if (host.__vn) return [...host.__vn]
  const out: ReconcileNodeLike[] = []
  let rem = Number(host.getAttribute?.('data-vn') || 0)
  for (let cur = host.nextSibling; rem > 0 && cur; cur = cur.nextSibling) {
    if (cur.nodeType === 1) {
      out.push(cur)
      rem--
    }
  }
  return out
}

function resolveUniqueKey(rawKey: unknown, seen: Set<unknown>, dup: [number]): unknown {
  if (!seen.has(rawKey)) {
    seen.add(rawKey)
    return rawKey
  }
  console.warn('[vue-static] Duplicate v-for :key detected:', rawKey)
  return `__vst_dup_${++dup[0]}_${String(rawKey)}`
}

export function safeMount<T>(name: string, fn: () => T): T | undefined {
  try {
    return fn()
  } catch (err) {
    console.error(`[vue-static] Failed to initialize <${name}>:`, err)
    const report = (globalThis as { reportError?: (error: unknown) => void }).reportError
    if (typeof report === 'function') report(err)
    return undefined
  }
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
      const dup: [number] = [0]
      for (let i = 0; i < entries.length; i++) {
        const [v, idx, k] = entries[i]!
        const slice = existing.slice(i * nodesPerRow, (i + 1) * nodesPerRow)
        state.map.set(resolveUniqueKey(getKey(v, idx, k), seen, dup), hydrateRow(slice, v, idx, k))
      }
      if (isAnchor) host.__vn = existing
      return
    }
    const toClear = isAnchor ? existing : Array.from(host.childNodes ?? host.children ?? [])
    if (skipInitialDom && entries.length === 0 && toClear.length === 0) return
    if (toClear.length > 0) {
      removeDomNodes(toClear)
      if (isAnchor) {
        host.__vn = []
      } else if (!toClear[0]?.parentNode && host.replaceChildren && doc) {
        if ((host.childNodes?.length ?? host.children?.length ?? 0) > 0) {
          host.replaceChildren(doc.createDocumentFragment())
        }
      }
    }
  }

  const oldKeys = [...state.map.keys()]
  const oldRecs = [...state.map.values()]
  const nextLen = entries.length
  const nextKeys = new Array<unknown>(nextLen)
  const seenKeys = new Set<unknown>()
  const dupSeq: [number] = [0]
  for (let i = 0; i < nextLen; i++) {
    const [v, idx, k] = entries[i]!
    nextKeys[i] = resolveUniqueKey(getKey(v, idx, k), seenKeys, dupSeq)
  }

  const prevNodes = isAnchor ? host.__vn : undefined
  let endAnchor: ReconcileNodeLike | null = isAnchor
    ? prevNodes?.length
      ? prevNodes[prevNodes.length - 1]!.nextSibling
      : host.nextSibling
    : null

  const nextRecs = new Array<ReconcileRowRecord<V, K>>(nextLen)
  let head = 0
  let oldEnd = oldKeys.length - 1
  let nextEnd = nextLen - 1

  while (head <= oldEnd && head <= nextEnd && Object.is(oldKeys[head], nextKeys[head])) {
    const [v, idx, k] = entries[head]!
    ;(nextRecs[head] = oldRecs[head]!).update(v, idx, k)
    head++
  }
  while (head <= oldEnd && head <= nextEnd && Object.is(oldKeys[oldEnd], nextKeys[nextEnd])) {
    const [v, idx, k] = entries[nextEnd]!
    ;(nextRecs[nextEnd] = oldRecs[oldEnd]!).update(v, idx, k)
    oldEnd--
    nextEnd--
  }

  const syncAnchor = () => {
    if (isAnchor) host.__vn = nextRecs.flatMap((r) => r.nodes)
  }
  const errors: unknown[] = []
  const removeRec = (r: ReconcileRowRecord<V, K>) => {
    try {
      if (r.block) r.block.dispose()
      else disposeDomNodes(r.nodes, r.stop)
    } catch (err) {
      errors.push(err)
    }
  }
  const rethrow = () => {
    if (errors.length > 0) throw errors[0]
  }
  const parent: ReconcileParentLike | null = isAnchor
    ? host.parentNode
    : (host as unknown as ReconcileParentLike)
  const setMap = () => {
    const m = new Map<unknown, ReconcileRowRecord<V, K>>()
    for (let i = 0; i < nextLen; i++) m.set(nextKeys[i], nextRecs[i]!)
    state.map = m
  }
  const replaceAll = () => {
    if (!doc || !parent) return
    const f = doc.createDocumentFragment()
    for (const r of nextRecs) for (const n of r.nodes) f.appendChild(n)
    parent.replaceChildren?.(f)
  }
  const anchorAfter = (from: number): ReconcileNodeLike | null => {
    for (let i = from; i < nextLen; i++) {
      if (nextRecs[i]!.nodes.length > 0) return nextRecs[i]!.nodes[0]!
    }
    return isAnchor ? endAnchor : null
  }

  if (head > oldEnd) {
    if (head <= nextEnd) {
      for (let i = head; i <= nextEnd; i++) {
        const [v, idx, k] = entries[i]!
        nextRecs[i] = createRow(v, idx, k)
      }
      setMap()
      if (parent) {
        if (!parent.insertBefore) replaceAll()
        else {
          const anchor = anchorAfter(nextEnd + 1)
          for (let i = head; i <= nextEnd; i++) {
            for (const n of nextRecs[i]!.nodes) parent.insertBefore(n, anchor)
          }
        }
      }
    }
    syncAnchor()
    return
  }

  if (head > nextEnd) {
    for (let i = head; i <= oldEnd; i++) removeRec(oldRecs[i]!)
    setMap()
    syncAnchor()
    rethrow()
    return
  }

  const oldMidIndex = new Map<unknown, number>()
  for (let i = head; i <= oldEnd; i++) oldMidIndex.set(oldKeys[i], i)

  const midLen = nextEnd - head + 1
  const midOldPos = new Array<number>(midLen)
  const keptOld = new Set<number>()
  for (let i = head; i <= nextEnd; i++) {
    const [v, idx, k] = entries[i]!
    const matched = oldMidIndex.get(nextKeys[i])
    if (matched !== undefined) {
      keptOld.add(matched)
      ;(nextRecs[i] = oldRecs[matched]!).update(v, idx, k)
      midOldPos[i - head] = matched
    } else {
      nextRecs[i] = createRow(v, idx, k)
      midOldPos[i - head] = -1
    }
  }

  for (let i = head; i <= oldEnd; i++) {
    if (!keptOld.has(i)) {
      const oldRec = oldRecs[i]!
      if (isAnchor && endAnchor && oldRec.nodes.includes(endAnchor)) {
        endAnchor = oldRec.nodes[oldRec.nodes.length - 1]!.nextSibling
      }
      removeRec(oldRec)
    }
  }

  setMap()
  if (!parent) return rethrow()
  if (!parent.insertBefore) {
    replaceAll()
    return rethrow()
  }

  const lisSet = new Set<number>()
  const tails: number[] = []
  const prev = new Array<number>(midLen).fill(-1)
  for (let m = 0; m < midLen; m++) {
    const pos = midOldPos[m]!
    if (pos < 0) continue
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (midOldPos[tails[mid]!]! < pos) lo = mid + 1
      else hi = mid
    }
    if (lo > 0) prev[m] = tails[lo - 1]!
    tails[lo] = m
  }
  for (let cur = tails.length > 0 ? tails[tails.length - 1]! : -1; cur >= 0; cur = prev[cur]!) {
    lisSet.add(cur)
  }

  let cursor = anchorAfter(nextEnd + 1)
  for (let m = midLen - 1; m >= 0; m--) {
    const rowNodes = nextRecs[head + m]!.nodes
    if (rowNodes.length === 0) continue
    if (midOldPos[m]! < 0 || !lisSet.has(m)) {
      const active = doc?.activeElement ?? null
      const selStart =
        active && typeof active.selectionStart === 'number' ? active.selectionStart : null
      const selEnd = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null
      let movedFocused = false
      for (let j = rowNodes.length - 1; j >= 0; j--) {
        const n = rowNodes[j]!
        if (active && (n === (active as unknown) || n.contains?.(active))) movedFocused = true
        if (n.nextSibling !== cursor || n.parentNode !== parent) parent.insertBefore(n, cursor)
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
  syncAnchor()
  rethrow()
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
