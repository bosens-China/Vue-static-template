import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import { DEFAULT_LAYOUT_PATHS, type LayoutAssetPaths } from '../build/layout-paths.js'
import { collectHoistableScopedSegments, type CssSegment } from './segments.js'

export interface CommonPrefixGroup {
  logicalFileName: string
  segments: CssSegment[]
  memberPages: Set<string>
  prefixLength: number
  hoistedSegmentIds?: ReadonlySet<string>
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

function countDistinctSeqKeys(
  memberIndices: readonly number[],
  fullSeqKeys: readonly string[],
): number {
  const keys = new Set<string>()
  for (const idx of memberIndices) keys.add(fullSeqKeys[idx]!)
  return keys.size
}

function isStrictPrefixOfSelected(
  candidatePrefix: readonly CssSegment[],
  selected: ReadonlyArray<{ segments: readonly CssSegment[] }>,
): boolean {
  const len = candidatePrefix.length
  for (const group of selected) {
    if (group.segments.length <= len) continue
    let matches = true
    for (let i = 0; i < len; i++) {
      if (group.segments[i]!.id !== candidatePrefix[i]!.id) {
        matches = false
        break
      }
    }
    if (matches) return true
  }
  return false
}

function hasDeeperMultiEntrySubgroup(
  compiledList: readonly CachedPageCompilation[],
  allSeqs: readonly CssSegment[][],
  fullSeqKeys: readonly string[],
  globalLcp: number,
): boolean {
  const root: TrieNode = { depth: 0, segment: null, members: [], children: new Map() }
  for (let i = 0; i < compiledList.length; i++) {
    const seq = allSeqs[i]!
    if (seq.length === 0) continue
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
      countDistinctEntries(node.members, compiledList) >= 2 &&
      countDistinctSeqKeys(node.members, fullSeqKeys) >= 2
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

function selectBestPrefixCandidate(
  unassigned: ReadonlySet<number>,
  compiledList: readonly CachedPageCompilation[],
  allSeqs: readonly CssSegment[][],
  fullSeqKeys: readonly string[],
  segByteCache: ReadonlyMap<string, number>,
  selected: ReadonlyArray<{ segments: readonly CssSegment[] }>,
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

    const distinctFull = countDistinctSeqKeys(node.members, fullSeqKeys)
    if (distinctFull < 2) return
    if (selected.length > 0 && distinctFull <= 2) {
      const allLayoutLess = node.members.every(
        (idx) => compiledList[idx]!.route.layouts.length === 0,
      )
      if (
        allLayoutLess &&
        isStrictPrefixOfSelected(allSeqs[node.members[0]!]!.slice(0, node.depth), selected)
      ) {
        return
      }
    }

    let firstRouteKey = compiledList[node.members[0]!]!.route.htmlFileName
    for (let i = 1; i < node.members.length; i++) {
      const key = compiledList[node.members[i]!]!.route.htmlFileName
      if (key.localeCompare(firstRouteKey) < 0) firstRouteKey = key
    }

    const copyMultiplier = distinctFull - 1
    const candidate: PrefixCandidate = {
      depth: node.depth,
      members: node.members,
      authoredBytes: curAuthored,
      totalBytes: curTotal,
      authoredSavings: copyMultiplier * curAuthored,
      totalSavings: copyMultiplier * curTotal,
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

function hoistSharedScopedComponentCss(
  groups: CommonPrefixGroup[],
  compiledList: readonly CachedPageCompilation[],
  pageSegments: ReadonlyMap<string, CssSegment[]>,
  layoutPaths: LayoutAssetPaths,
): CommonPrefixGroup[] {
  const sortedPages = [...compiledList].sort((a, b) =>
    a.route.htmlFileName.localeCompare(b.route.htmlFileName),
  )
  const hoistabilityCache = new Map<string, boolean>()

  if (groups.length === 0) {
    const hoisted = collectHoistableScopedSegments(
      sortedPages,
      pageSegments,
      0,
      new Set(),
      hoistabilityCache,
    )
    if (hoisted.length === 0) return groups
    const hoistedIds = new Set(hoisted.map((s) => s.id))
    const memberPages = new Set<string>()
    for (const compiled of sortedPages) {
      const segs = pageSegments.get(compiled.route.htmlFileName) ?? []
      if (segs.some((s) => hoistedIds.has(s.id))) {
        memberPages.add(compiled.route.htmlFileName)
      }
    }
    if (memberPages.size < 2) return groups
    return [
      {
        logicalFileName: layoutPaths.commonCssFile,
        segments: hoisted,
        memberPages,
        prefixLength: 0,
        hoistedSegmentIds: hoistedIds,
      },
    ]
  }

  return groups.map((group) => {
    const groupPages = sortedPages.filter((c) => group.memberPages.has(c.route.htmlFileName))
    const prefixIds = new Set(group.segments.map((s) => s.id))
    const hoisted = collectHoistableScopedSegments(
      groupPages,
      pageSegments,
      group.prefixLength,
      prefixIds,
      hoistabilityCache,
    )
    if (hoisted.length === 0) return group
    return {
      ...group,
      segments: [...group.segments, ...hoisted],
      hoistedSegmentIds: new Set(hoisted.map((s) => s.id)),
    }
  })
}

export function planCommonPrefixGroups(
  compiledList: readonly CachedPageCompilation[],
  pageSegments: ReadonlyMap<string, CssSegment[]>,
  layoutPaths: LayoutAssetPaths = DEFAULT_LAYOUT_PATHS,
): CommonPrefixGroup[] {
  if (compiledList.length < 2) return []

  const allSeqs = compiledList.map((c) => pageSegments.get(c.route.htmlFileName) ?? [])
  const fullSeqKeys = allSeqs.map((seq) => seq.map((s) => s.id).join('\0'))
  const globalLcp = computeCommonPrefixLength(allSeqs)
  let groups: CommonPrefixGroup[]

  if (!hasDeeperMultiEntrySubgroup(compiledList, allSeqs, fullSeqKeys, globalLcp)) {
    groups =
      globalLcp === 0
        ? []
        : [
            {
              logicalFileName: layoutPaths.commonCssFile,
              segments: allSeqs[0]!.slice(0, globalLcp),
              memberPages: new Set(compiledList.map((c) => c.route.htmlFileName)),
              prefixLength: globalLcp,
            },
          ]
  } else {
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
      if (allSeqs[i]!.length > 0) unassigned.add(i)
    }

    const selected: Array<{
      segments: CssSegment[]
      memberPages: Set<string>
      prefixLength: number
    }> = []

    while (unassigned.size >= 2) {
      const best = selectBestPrefixCandidate(
        unassigned,
        compiledList,
        allSeqs,
        fullSeqKeys,
        segByteCache,
        selected,
      )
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
      groups =
        globalLcp === 0
          ? []
          : [
              {
                logicalFileName: layoutPaths.commonCssFile,
                segments: allSeqs[0]!.slice(0, globalLcp),
                memberPages: new Set(compiledList.map((c) => c.route.htmlFileName)),
                prefixLength: globalLcp,
              },
            ]
    } else {
      groups = selected.map((group, idx) => ({
        logicalFileName:
          idx === 0 ? layoutPaths.commonCssFile : `${layoutPaths.cssPrefix}common-${idx + 1}.css`,
        segments: group.segments,
        memberPages: group.memberPages,
        prefixLength: group.prefixLength,
      }))
    }
  }

  return hoistSharedScopedComponentCss(groups, compiledList, pageSegments, layoutPaths)
}
