import type { CachedPageCompilation } from '../../types.js'
import { planCommonPrefixGroups } from './prefix-groups.js'
import type { CssLayerKind, CssSegment } from './segments.js'

export interface CssBundleBucket {
  logicalFileName: string
  disambiguationBase?: string
  kind: 'style' | 'common' | 'page'
  segments: CssSegment[]
}

export interface CssBundlePlan {
  buckets: CssBundleBucket[]
  pageBucketIndices: Map<string, number[]>
}

interface RemainderGroup {
  key: string
  segments: CssSegment[]
  members: CachedPageCompilation[]
  firstRouteKey: string
}

const LAYER_ORDER: readonly CssLayerKind[] = ['uno', 'transitions', 'shared', 'component', 'page']

function allocateSequentialBucketName(
  stemPrefix: string,
  allocatedNames: Set<string>,
  allowBare = false,
): string {
  if (allowBare) {
    const bare = `${stemPrefix}.css`
    if (!allocatedNames.has(bare)) {
      allocatedNames.add(bare)
      return bare
    }
  }
  let suffix = 2
  let candidate = `${stemPrefix}-${suffix}.css`
  while (allocatedNames.has(candidate)) {
    candidate = `${stemPrefix}-${++suffix}.css`
  }
  allocatedNames.add(candidate)
  return candidate
}

function planSiteWideSingleCss(
  compiledList: readonly CachedPageCompilation[],
  pageSegments: ReadonlyMap<string, CssSegment[]>,
): CssBundlePlan {
  const seen = new Set<string>()
  const merged: CssSegment[] = []
  for (const targetLayer of LAYER_ORDER) {
    for (const { route } of compiledList) {
      for (const seg of pageSegments.get(route.htmlFileName) ?? []) {
        if (seg.layer !== targetLayer || seen.has(seg.id)) continue
        seen.add(seg.id)
        merged.push(seg)
      }
    }
  }

  const pageBucketIndices = new Map<string, number[]>()
  if (merged.length === 0) {
    for (const { route } of compiledList) pageBucketIndices.set(route.htmlFileName, [])
    return { buckets: [], pageBucketIndices }
  }

  for (const { route } of compiledList) pageBucketIndices.set(route.htmlFileName, [0])
  return {
    buckets: [{ logicalFileName: 'assets/css/style.css', kind: 'style', segments: merged }],
    pageBucketIndices,
  }
}

export function planSiteCssBuckets(params: {
  compiledList: readonly CachedPageCompilation[]
  pageSegments: ReadonlyMap<string, CssSegment[]>
  cssCodeSplit: boolean
}): CssBundlePlan {
  const { compiledList, pageSegments, cssCodeSplit } = params
  if (compiledList.length === 0) return { buckets: [], pageBucketIndices: new Map() }
  if (!cssCodeSplit) return planSiteWideSingleCss(compiledList, pageSegments)

  const pageBucketIndices = new Map<string, number[]>()
  if (compiledList.length === 1) {
    const only = compiledList[0]!
    const segs = pageSegments.get(only.route.htmlFileName) ?? []
    if (segs.length === 0) {
      pageBucketIndices.set(only.route.htmlFileName, [])
      return { buckets: [], pageBucketIndices }
    }
    pageBucketIndices.set(only.route.htmlFileName, [0])
    return {
      buckets: [
        {
          logicalFileName: `assets/css/pages/${only.route.pagePrefix}.css`,
          kind: 'page',
          segments: segs,
        },
      ],
      pageBucketIndices,
    }
  }

  const commonGroups = planCommonPrefixGroups(compiledList, pageSegments)
  const buckets: CssBundleBucket[] = []
  const allocatedNames = new Set<string>()
  const assignedCommonByPage = new Map<string, { bucketIdx: number; prefixLength: number }>()

  for (const group of commonGroups) {
    const bucketIdx = buckets.length
    buckets.push({
      logicalFileName: group.logicalFileName,
      kind: 'common',
      segments: group.segments,
    })
    allocatedNames.add(group.logicalFileName)
    for (const htmlFileName of group.memberPages) {
      assignedCommonByPage.set(htmlFileName, {
        bucketIdx,
        prefixLength: group.prefixLength,
      })
    }
  }

  const remainderGroups = new Map<string, RemainderGroup>()
  for (const compiled of compiledList) {
    const assigned = assignedCommonByPage.get(compiled.route.htmlFileName)
    pageBucketIndices.set(compiled.route.htmlFileName, assigned ? [assigned.bucketIdx] : [])
    const prefixLen = assigned ? assigned.prefixLength : 0
    const rem = (pageSegments.get(compiled.route.htmlFileName) ?? []).slice(prefixLen)
    if (rem.length === 0) continue
    const key = rem.map((s) => s.id).join('\0')
    const existing = remainderGroups.get(key)
    if (existing) {
      existing.members.push(compiled)
      if (compiled.route.htmlFileName.localeCompare(existing.firstRouteKey) < 0) {
        existing.firstRouteKey = compiled.route.htmlFileName
      }
    } else {
      remainderGroups.set(key, {
        key,
        segments: rem,
        members: [compiled],
        firstRouteKey: compiled.route.htmlFileName,
      })
    }
  }

  const singleGroups: RemainderGroup[] = []
  const batchGroupsByKey = new Map<string, { batchSlug: string; groups: RemainderGroup[] }>()
  const crossEntryGroups: RemainderGroup[] = []
  for (const group of remainderGroups.values()) {
    if (group.members.length === 1) {
      singleGroups.push(group)
      continue
    }
    const first = group.members[0]!.route
    const sameBatch =
      Boolean(first.batchSlug) &&
      group.members.every(
        (m) => m.route.entryFile === first.entryFile && m.route.batchSlug === first.batchSlug,
      )
    if (sameBatch && first.batchSlug) {
      const batchKey = `${first.entryFile}::${first.batchSlug}`
      const entry = batchGroupsByKey.get(batchKey)
      if (entry) entry.groups.push(group)
      else batchGroupsByKey.set(batchKey, { batchSlug: first.batchSlug, groups: [group] })
    } else {
      crossEntryGroups.push(group)
    }
  }

  const registerBucket = (bucket: CssBundleBucket, members: readonly CachedPageCompilation[]) => {
    const idx = buckets.length
    buckets.push(bucket)
    for (const m of members) pageBucketIndices.get(m.route.htmlFileName)!.push(idx)
  }

  for (const group of singleGroups) {
    const route = group.members[0]!.route
    const preferred = `assets/css/pages/${route.pagePrefix}.css`
    if (!allocatedNames.has(preferred)) {
      allocatedNames.add(preferred)
      registerBucket(
        { logicalFileName: preferred, kind: 'page', segments: group.segments },
        group.members,
      )
    } else {
      const logicalFileName = allocateSequentialBucketName(
        `assets/css/pages/${route.pagePrefix}`,
        allocatedNames,
      )
      registerBucket(
        {
          logicalFileName,
          disambiguationBase: preferred,
          kind: 'page',
          segments: group.segments,
        },
        group.members,
      )
    }
  }

  for (const { batchSlug, groups } of batchGroupsByKey.values()) {
    groups.sort(
      (a, b) =>
        b.members.length - a.members.length || a.firstRouteKey.localeCompare(b.firstRouteKey),
    )
    const preferredBase = `assets/css/pages/${batchSlug}.css`
    groups.forEach((group, idx) => {
      if (idx === 0 && !allocatedNames.has(preferredBase)) {
        allocatedNames.add(preferredBase)
        registerBucket(
          { logicalFileName: preferredBase, kind: 'page', segments: group.segments },
          group.members,
        )
        return
      }
      const logicalFileName = allocateSequentialBucketName(
        `assets/css/pages/${batchSlug}`,
        allocatedNames,
      )
      registerBucket(
        {
          logicalFileName,
          disambiguationBase: preferredBase,
          kind: 'page',
          segments: group.segments,
        },
        group.members,
      )
    })
  }

  crossEntryGroups.sort(
    (a, b) => b.members.length - a.members.length || a.firstRouteKey.localeCompare(b.firstRouteKey),
  )
  for (const group of crossEntryGroups) {
    const logicalFileName = allocateSequentialBucketName(
      'assets/css/pages/shared',
      allocatedNames,
      true,
    )
    registerBucket(
      {
        logicalFileName,
        disambiguationBase: 'assets/css/pages/shared.css',
        kind: 'page',
        segments: group.segments,
      },
      group.members,
    )
  }

  return { buckets, pageBucketIndices }
}
