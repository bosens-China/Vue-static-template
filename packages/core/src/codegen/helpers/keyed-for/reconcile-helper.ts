export function buildReconcileKeyedHelperCode(fnName = '__reconcileKeyed'): string {
  return `function ${fnName}(host, state, entries, getKey, createRow, hydrateRow, nodesPerRow, skipInitialDom) {
  const isAnchor = host.tagName === 'TEMPLATE' || Boolean(host.__isAnchor)
  const readAnchorNodes = () => {
    if (host.__vn) return [...host.__vn]
    const out = []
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
  if (!state.hydrated) {
    state.hydrated = true
    const existing = isAnchor ? readAnchorNodes() : Array.from(host.children ?? [])
    if (hydrateRow && nodesPerRow > 0 && existing.length > 0 && existing.length === entries.length * nodesPerRow) {
      const seen = new Set()
      let dup = 0
      for (let i = 0; i < entries.length; i++) {
        const [v, idx, k] = entries[i]
        const rawKey = getKey(v, idx, k)
        let mapKey = rawKey
        if (seen.has(rawKey)) {
          console.warn('[vue-static] Duplicate v-for :key detected:', rawKey)
          mapKey = '__vst_dup_' + (++dup) + '_' + String(rawKey)
        } else {
          seen.add(rawKey)
        }
        const slice = existing.slice(i * nodesPerRow, (i + 1) * nodesPerRow)
        state.map.set(mapKey, hydrateRow(slice, v, idx, k))
      }
      if (isAnchor) host.__vn = existing
      return
    }
    if (skipInitialDom && existing.length === 0) return
    if (existing.length > 0) {
      for (const n of existing) n.parentNode?.removeChild(n)
      if (isAnchor) host.__vn = []
      else if (!existing[0]?.parentNode && host.replaceChildren) {
        if ((host.children?.length ?? 0) > 0) host.replaceChildren(document.createDocumentFragment())
      }
    }
  }
  const oldIndexByKey = new Map()
  let oldIdx = 0
  for (const k of state.map.keys()) oldIndexByKey.set(k, oldIdx++)
  const nextMap = new Map()
  const nextList = []
  const seenKeys = new Set()
  let dupSeq = 0
  for (let i = 0; i < entries.length; i++) {
    const [v, idx, k] = entries[i]
    const rawKey = getKey(v, idx, k)
    let mapKey = rawKey
    if (seenKeys.has(rawKey)) {
      console.warn('[vue-static] Duplicate v-for :key detected:', rawKey)
      mapKey = '__vst_dup_' + (++dupSeq) + '_' + String(rawKey)
    } else {
      seenKeys.add(rawKey)
    }
    let rec = state.map.get(mapKey)
    let oldPos = -1
    if (rec) {
      oldPos = oldIndexByKey.get(mapKey)
      rec.update(v, idx, k)
    } else {
      rec = createRow(v, idx, k)
    }
    nextMap.set(mapKey, rec)
    nextList.push({ rec, oldPos })
  }
  let endAnchor = null
  if (isAnchor) {
    const prevNodes = host.__vn
    if (prevNodes && prevNodes.length > 0) {
      endAnchor = prevNodes[prevNodes.length - 1].nextSibling
    } else {
      endAnchor = host.nextSibling
    }
  }
  for (const [oldKey, oldRec] of state.map) {
    if (!nextMap.has(oldKey)) {
      if (isAnchor && endAnchor && oldRec.nodes.includes(endAnchor)) {
        endAnchor = oldRec.nodes[oldRec.nodes.length - 1].nextSibling
      }
      oldRec.stop?.()
      for (const n of oldRec.nodes) n.parentNode?.removeChild(n)
    }
  }
  state.map = nextMap
  const parent = isAnchor ? host.parentNode : host
  if (!parent) return
  if (!parent.insertBefore) {
    const frag = document.createDocumentFragment()
    for (const item of nextList) for (const n of item.rec.nodes) frag.appendChild(n)
    parent.replaceChildren(frag)
    return
  }
  const lisSet = new Set()
  const tails = []
  const prev = new Array(nextList.length).fill(-1)
  for (let i = 0; i < nextList.length; i++) {
    const pos = nextList[i].oldPos
    if (pos < 0) continue
    let lo = 0, hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (nextList[tails[mid]].oldPos < pos) lo = mid + 1
      else hi = mid
    }
    if (lo > 0) prev[i] = tails[lo - 1]
    tails[lo] = i
  }
  if (tails.length > 0) {
    let cur = tails[tails.length - 1]
    while (cur >= 0) {
      lisSet.add(cur)
      cur = prev[cur]
    }
  }
  let cursor = isAnchor ? endAnchor : null
  for (let i = nextList.length - 1; i >= 0; i--) {
    const { rec, oldPos } = nextList[i]
    const rowNodes = rec.nodes
    if (rowNodes.length === 0) continue
    if (oldPos < 0 || !lisSet.has(i)) {
      const active = typeof document !== 'undefined' ? document.activeElement : null
      const selStart = active && typeof active.selectionStart === 'number' ? active.selectionStart : null
      const selEnd = active && typeof active.selectionEnd === 'number' ? active.selectionEnd : null
      let movedFocused = false
      for (let j = rowNodes.length - 1; j >= 0; j--) {
        const n = rowNodes[j]
        if (active && (n === active || n.contains?.(active))) movedFocused = true
        if (n.nextSibling !== cursor || n.parentNode !== parent) {
          parent.insertBefore(n, cursor)
        }
        cursor = n
      }
      if (movedFocused && active && document.activeElement !== active) {
        active.focus?.()
        if (selStart !== null && selEnd !== null) active.setSelectionRange?.(selStart, selEnd)
      }
    } else {
      cursor = rowNodes[0]
    }
  }
  if (isAnchor) host.__vn = nextList.flatMap((x) => x.rec.nodes)
}`
}
