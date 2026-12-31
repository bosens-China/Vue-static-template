import crypto from 'node:crypto'
import path from 'node:path'
import postcss, { type Container } from 'postcss'
import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation } from '../../types.js'
import { DEFAULT_LAYOUT_PATHS } from '../build/layout-paths.js'

export type CssLayerKind = 'uno' | 'transitions' | 'shared' | 'component' | 'page'

export interface CssSegment {
  id: string
  layer: CssLayerKind
  rawCode: string
  label: string
  preprocessFileName: string
  sourceFile?: string
}

const SHARED_CSS_PREFIX = DEFAULT_LAYOUT_PATHS.cssSharedPrefix
const KEYFRAME_AT_RULES = new Set(['keyframes', '-webkit-keyframes', '-moz-keyframes'])
const GROUPING_AT_RULES = new Set(['media', 'supports', 'container', 'starting-style'])
const DATA_V_ATTR_RE = /\[data-v-([A-Za-z0-9_-]+)\]/g

function skipQuoted(str: string, start: number): number {
  const q = str[start]!
  let i = start + 1
  while (i < str.length && str[i] !== q) {
    i += str[i] === '\\' ? 2 : 1
  }
  return i + 1
}

function findMatchingParen(str: string, openIdx: number): number {
  let depth = 1
  let i = openIdx + 1
  while (i < str.length && depth > 0) {
    const ch = str[i]!
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipQuoted(str, i)
      continue
    }
    if (ch === '(') depth++
    else if (ch === ')') depth--
    i++
  }
  return i
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]!
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipQuoted(str, i) - 1
      continue
    }
    if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1)
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i))
      start = i + 1
    }
  }
  parts.push(str.slice(start))
  return parts
}

function addDataVScopes(text: string, out: Set<string>): void {
  DATA_V_ATTR_RE.lastIndex = 0
  let match = DATA_V_ATTR_RE.exec(text)
  while (match !== null) {
    const scopeId = match[1]!
    out.add(scopeId)
    if (scopeId.endsWith('-s') && scopeId.length > 2) {
      out.add(scopeId.slice(0, -2))
    }
    match = DATA_V_ATTR_RE.exec(text)
  }
}

function extractScopeCandidates(selector: string): Set<string> {
  const candidates = new Set<string>()
  let outer = ''
  let i = 0
  while (i < selector.length) {
    const ch = selector[i]!
    if (ch === '\\') {
      outer += selector.slice(i, i + 2)
      i += 2
      continue
    }
    if (ch === '"' || ch === "'") {
      const next = skipQuoted(selector, i)
      outer += selector.slice(i, next)
      i = next
      continue
    }
    if (ch === ':' && selector[i - 1] !== ':' && selector[i - 1] !== '\\') {
      const rest = selector.slice(i).toLowerCase()
      const stripLen = rest.startsWith(':not(') || rest.startsWith(':has(') ? 4 : 0
      const listLen = rest.startsWith(':is(') ? 3 : rest.startsWith(':where(') ? 6 : 0
      if (stripLen > 0) {
        i = findMatchingParen(selector, i + stripLen)
        continue
      }
      if (listLen > 0) {
        const end = findMatchingParen(selector, i + listLen)
        const inner = selector.slice(i + listLen + 1, Math.max(i + listLen + 1, end - 1))
        const branches = splitTopLevelCommas(inner).map((b) => extractScopeCandidates(b))
        if (branches.length > 0) {
          let common = new Set(branches[0])
          for (let b = 1; b < branches.length && common.size > 0; b++) {
            const branch = branches[b]!
            common = new Set([...common].filter((id) => branch.has(id)))
          }
          for (const id of common) candidates.add(id)
        }
        i = end
        continue
      }
    }
    outer += ch
    i++
  }
  addDataVScopes(outer, candidates)
  return candidates
}

/**
 * Returns true iff a compiled CSS segment contains at least one rule and every
 * element-matching rule is strictly scoped to a single component `[data-v-<id>]`
 * attribute (allowing Vue `:slotted` `[data-v-<id>-s]`, nested rules inside a
 * scoped parent, grouping at-rules like `@media`/`@supports`/`@container`, and
 * `@keyframes`). Rejects any unscoped rule, `:global()`, `@import`, `@layer`,
 * `@font-face`, `@property`, etc. so hoisting out of DFS order is 100% cascade-safe.
 */
export function isStrictlyScopedComponentCss(rawCode: string): boolean {
  if (!rawCode.includes('[data-v-')) return false
  let root: postcss.Root
  try {
    root = postcss.parse(rawCode)
  } catch {
    return false
  }

  let sharedScopes: Set<string> | null = null
  let scopedRuleCount = 0

  const visit = (container: Container, insideScopedRule: boolean): boolean => {
    if (!container.nodes) return true
    for (const node of container.nodes) {
      if (node.type === 'comment' || node.type === 'decl') continue
      if (node.type === 'atrule') {
        const name = node.name.toLowerCase()
        if (KEYFRAME_AT_RULES.has(name)) continue
        if (GROUPING_AT_RULES.has(name)) {
          if (!visit(node, insideScopedRule)) return false
          continue
        }
        return false
      }
      if (node.type === 'rule') {
        if (!insideScopedRule) {
          if (node.selectors.length === 0) return false
          for (const sel of node.selectors) {
            const candidates = extractScopeCandidates(sel)
            if (candidates.size === 0) return false
            if (sharedScopes === null) {
              sharedScopes = candidates
            } else {
              const next = new Set<string>()
              for (const sc of sharedScopes) {
                if (candidates.has(sc)) next.add(sc)
              }
              if (next.size === 0) return false
              sharedScopes = next
            }
          }
          scopedRuleCount++
        }
        if (!visit(node, true)) return false
      }
    }
    return true
  }

  return visit(root, false) && scopedRuleCount > 0
}

export function isOrderSafeHoistableSegment(seg: CssSegment): boolean {
  return seg.layer === 'component' && isStrictlyScopedComponentCss(seg.rawCode)
}

export function collectHoistableScopedSegments(
  pages: readonly CachedPageCompilation[],
  pageSegments: ReadonlyMap<string, CssSegment[]>,
  prefixLength: number,
  excludedIds: ReadonlySet<string>,
  hoistabilityCache: Map<string, boolean>,
): CssSegment[] {
  const statsById = new Map<
    string,
    { segment: CssSegment; remKeys: Set<string>; entries: Set<string> }
  >()

  for (const compiled of pages) {
    const rem = (pageSegments.get(compiled.route.htmlFileName) ?? []).slice(prefixLength)
    if (rem.length === 0) continue
    const remKey = rem.map((s) => s.id).join('\0')
    const entryKey = normalizeFsPath(compiled.route.entryFile)

    for (const seg of rem) {
      if (excludedIds.has(seg.id)) continue
      let hoistable = hoistabilityCache.get(seg.id)
      if (hoistable === undefined) {
        hoistable = isOrderSafeHoistableSegment(seg)
        hoistabilityCache.set(seg.id, hoistable)
      }
      if (!hoistable) continue

      let stat = statsById.get(seg.id)
      if (!stat) {
        stat = { segment: seg, remKeys: new Set(), entries: new Set() }
        statsById.set(seg.id, stat)
      }
      stat.remKeys.add(remKey)
      stat.entries.add(entryKey)
    }
  }

  const hoisted: CssSegment[] = []
  for (const stat of statsById.values()) {
    if (stat.remKeys.size >= 2 && (stat.remKeys.size >= 3 || stat.entries.size >= 2)) {
      hoisted.push(stat.segment)
    }
  }
  return hoisted
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function formatSegmentLabel(
  fileName: string,
  sourceFile: string | undefined,
  rootDir: string,
): string {
  if (!sourceFile) return fileName
  const absRoot = path.resolve(rootDir)
  const absSource = path.resolve(sourceFile)
  const rel = normalizeFsPath(path.relative(absRoot, absSource))
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel
  }
  const norm = normalizeFsPath(absSource)
  const nmIdx = norm.lastIndexOf('/node_modules/')
  if (nmIdx !== -1) {
    return norm.slice(nmIdx + '/node_modules/'.length)
  }
  return fileName
}

export function buildPageCssSegments(params: {
  compiledList: readonly CachedPageCompilation[]
  rootDir: string
  rawUnoCss: string | null
  unoFileName: string
  rawTransitionsCss: string | null
  transitionsFileName: string
}): Map<string, CssSegment[]> {
  const { compiledList, rootDir, rawUnoCss, unoFileName, rawTransitionsCss, transitionsFileName } =
    params
  const prefixSegments: CssSegment[] = []
  if (rawUnoCss && rawUnoCss.trim().length > 0) {
    prefixSegments.push({
      id: 'uno',
      layer: 'uno',
      rawCode: rawUnoCss,
      label: 'uno.css',
      preprocessFileName: unoFileName,
    })
  }
  if (rawTransitionsCss && rawTransitionsCss.trim().length > 0) {
    prefixSegments.push({
      id: 'transitions',
      layer: 'transitions',
      rawCode: rawTransitionsCss,
      label: 'transitions.css',
      preprocessFileName: transitionsFileName,
    })
  }

  const pageSegments = new Map<string, CssSegment[]>()
  for (const { route, result } of compiledList) {
    const pageOwnFile =
      route.styleFileName ?? `${DEFAULT_LAYOUT_PATHS.cssPagesPrefix}${route.pagePrefix}.css`
    const list: CssSegment[] = [...prefixSegments]
    for (const style of result.styles) {
      if (style.code.trim().length === 0) continue
      const isPageOwn = style.fileName === pageOwnFile
      const isShared = !isPageOwn && style.fileName.startsWith(SHARED_CSS_PREFIX)
      const layer: CssLayerKind = isPageOwn ? 'page' : isShared ? 'shared' : 'component'
      const normSource = style.sourceFile
        ? normalizeFsPath(path.resolve(style.sourceFile))
        : style.fileName
      const id = isShared
        ? style.sourceFile
          ? `shared:${normSource}`
          : `shared:${style.fileName}:${sha256Hex(style.code)}`
        : `sfc:${normSource}:${sha256Hex(style.code)}`

      list.push({
        id,
        layer,
        rawCode: style.code,
        label: formatSegmentLabel(style.fileName, style.sourceFile, rootDir),
        preprocessFileName: style.fileName,
        sourceFile: style.sourceFile,
      })
    }
    pageSegments.set(route.htmlFileName, list)
  }

  return pageSegments
}
