import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import type { CssSegment } from './segments.js'

export interface CommonPrefixGroup {
  logicalFileName: string
  segments: CssSegment[]
  memberPages: Set<string>
  prefixLength: number
}

interface TrieNode {
  depth: number
  segment: CssSegment | null
  members: number[]
  children: Map<string, TrieNode>
}

interface PrefixCandidate {
  depth: number
  members: number[]
  authoredBytes: number
  totalBytes: number
  authoredSavings: number
  totalSavings: number
  firstRouteKey: string
}

function isAuthoredCssLayer(seg: CssSegment): boolean {
  return seg.layer !== 'uno' && seg.layer !== 'transitions'
}

export function computeCommonPrefixLength(allSeqs: readonly CssSegment[][]): number {
  if (allSeqs.length === 0) return 0
  const firstSeq = allSeqs[0]!
  let lcpLen = firstSeq.length
  for (let i = 1; i < allSeqs.length && lcpLen > 0; i++) {
    const seq = allSeqs[i]!
    let k = 0
    while (k < lcpLen && k < seq.length && firstSeq[k]!.id === seq[k]!.id) k++
    lcpLen = k
  }
  return lcpLen
}

function countDistinctEntries(
  memberIndices: readonly number[],
  pages: readonly CachedPageCompilation[],
): number {
  const entries = new Set<string>()
  for (const idx of memberIndices) {
    entries.add(normalizeFsPath(pages[idx]!.route.entryFile))
  }
  return entries.size
}

function hasDeeperMultiEntryLayoutSubgroup(
  compiledList: readonly CachedPageCompilation[],
  allSeqs: readonly CssSegment[][],
  globalLcp: number,
): boolean {
  const root: TrieNode = { depth: 0, segment: null, members: [], children: new Map() }
  for (let i = 0; i < compiledList.length; i++) {
    if (compiledList[i]!.route.layouts.length === 0) continue
    const seq = allSeqs[i]!
    let cur = root
    for (let d = 0; d < seq.length; d++) {
      const seg = seq[d]!
      let child = cur.children.get(seg.id)
      if (!child) {
        child = { depth: d + 1, segment: seg, members: [], children: new Map() }
        cur.children.set(seg.id, child)
      }
      child.members.push(i)
      cur = child
    }
  }

  const checkNode = (node: TrieNode, hasAuthoredBeyondGlobal: boolean): boolean => {
    const nextAuthored =
      hasAuthoredBeyondGlobal ||
      (node.depth > globalLcp && node.segment !== null && isAuthoredCssLayer(node.segment))
    if (
      node.depth > globalLcp &&
      nextAuthored &&
      node.members.length >= 2 &&
      node.members.length < compiledList.length &&
      countDistinctEntries(node.members, compiledList) >= 2
    ) {
      return true
    }
    for (const child of node.children.values()) {
      if (child.members.length >= 2 && checkNode(child, nextAuthored)) return true
    }
    return false
  }

  return checkNode(root, false)
}

function selectBestLayoutPrefixCandidate(
  unassigned: ReadonlySet<number>,
  compiledList: readonly CachedPageCompilation[],
  allSeqs: readonly CssSegment[][],
  segByteCache: ReadonlyMap<string, number>,
): PrefixCandidate | null {
  const root: TrieNode = { depth: 0, segment: null, members: [], children: new Map() }
  for (const idx of unassigned) {
    const seq = allSeqs[idx]!
    let cur = root
    for (let d = 0; d < seq.length; d++) {
      const seg = seq[d]!
      let child = cur.children.get(seg.id)
      if (!child) {
        child = { depth: d + 1, segment: seg, members: [], children: new Map() }
        cur.children.set(seg.id, child)
      }
      child.members.push(idx)
      cur = child
    }
  }

  let best: PrefixCandidate | null = null

  const visit = (node: TrieNode, authoredBytes: number, totalBytes: number): void => {
    let curAuthored = authoredBytes
    let curTotal = totalBytes
    if (node.segment) {
      const b =
        segByteCache.get(node.segment.id) ?? Buffer.byteLength(node.segment.rawCode, 'utf-8')
      curTotal += b
      if (isAuthoredCssLayer(node.segment)) curAuthored += b
    }

    let dominatedByChild = false
    for (const child of node.children.values()) {
      if (child.members.length === node.members.length) dominatedByChild = true
      if (child.members.length >= 2) visit(child, curAuthored, curTotal)
    }

    if (
      node.depth === 0 ||
      dominatedByChild ||
      curAuthored === 0 ||
      node.members.length < 2 ||
      countDistinctEntries(node.members, compiledList) < 2
    ) {
      return
    }

    let firstRouteKey = compiledList[node.members[0]!]!.route.htmlFileName
    for (let i = 1; i < node.members.length; i++) {
      const key = compiledList[node.members[i]!]!.route.htmlFileName
      if (key.localeCompare(firstRouteKey) < 0) firstRouteKey = key
    }

    const candidate: PrefixCandidate = {
      depth: node.depth,
      members: node.members,
      authoredBytes: curAuthored,
      totalBytes: curTotal,
      authoredSavings: (node.members.length - 1) * curAuthored,
      totalSavings: (node.members.length - 1) * curTotal,
      firstRouteKey,
    }

    if (
      !best ||
      candidate.authoredSavings > best.authoredSavings ||
      (candidate.authoredSavings === best.authoredSavings &&
        (candidate.totalSavings > best.totalSavings ||
          (candidate.totalSavings === best.totalSavings &&
            (candidate.depth > best.depth ||
              (candidate.depth === best.depth &&
                (candidate.members.length > best.members.length ||
                  (candidate.members.length === best.members.length &&
                    candidate.firstRouteKey.localeCompare(best.firstRouteKey) < 0)))))))
    ) {
      best = candidate
    }
  }

  visit(root, 0, 0)
  return best
}

export function planCommonPrefixGroups(
  compiledList: readonly CachedPageCompilation[],
  pageSegments: ReadonlyMap<string, CssSegment[]>,
): CommonPrefixGroup[] {
  if (compiledList.length < 2) return []

  const allSeqs = compiledList.map((c) => pageSegments.get(c.route.htmlFileName) ?? [])
  const globalLcp = computeCommonPrefixLength(allSeqs)

  if (!hasDeeperMultiEntryLayoutSubgroup(compiledList, allSeqs, globalLcp)) {
    if (globalLcp === 0) return []
    return [
      {
        logicalFileName: 'assets/css/common.css',
        segments: allSeqs[0]!.slice(0, globalLcp),
        memberPages: new Set(compiledList.map((c) => c.route.htmlFileName)),
        prefixLength: globalLcp,
      },
    ]
  }

  const segByteCache = new Map<string, number>()
  for (const seq of allSeqs) {
    for (const seg of seq) {
      if (!segByteCache.has(seg.id)) {
        segByteCache.set(seg.id, Buffer.byteLength(seg.rawCode, 'utf-8'))
      }
    }
  }

  const unassigned = new Set<number>()
  for (let i = 0; i < compiledList.length; i++) {
    if (compiledList[i]!.route.layouts.length > 0 && allSeqs[i]!.length > 0) {
      unassigned.add(i)
    }
  }

  const selected: Array<{
    segments: CssSegment[]
    memberPages: Set<string>
    prefixLength: number
  }> = []

  while (unassigned.size >= 2) {
    const best = selectBestLayoutPrefixCandidate(unassigned, compiledList, allSeqs, segByteCache)
    if (!best) break
    const firstMemberIdx = best.members[0]!
    const memberPages = new Set<string>()
    for (const idx of best.members) {
      unassigned.delete(idx)
      memberPages.add(compiledList[idx]!.route.htmlFileName)
    }
    selected.push({
      segments: allSeqs[firstMemberIdx]!.slice(0, best.depth),
      memberPages,
      prefixLength: best.depth,
    })
  }

  if (selected.length === 0) {
    if (globalLcp === 0) return []
    return [
      {
        logicalFileName: 'assets/css/common.css',
        segments: allSeqs[0]!.slice(0, globalLcp),
        memberPages: new Set(compiledList.map((c) => c.route.htmlFileName)),
        prefixLength: globalLcp,
      },
    ]
  }

  return selected.map((group, idx) => ({
    logicalFileName: idx === 0 ? 'assets/css/common.css' : `assets/css/common-${idx + 1}.css`,
    segments: group.segments,
    memberPages: group.memberPages,
    prefixLength: group.prefixLength,
  }))
}
