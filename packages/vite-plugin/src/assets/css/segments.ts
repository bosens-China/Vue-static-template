import crypto from 'node:crypto'
import path from 'node:path'
import type { CachedPageCompilation } from '../../types.js'

export type CssLayerKind = 'uno' | 'transitions' | 'shared' | 'component' | 'page'

export interface CssSegment {
  id: string
  layer: CssLayerKind
  rawCode: string
  label: string
  preprocessFileName: string
  sourceFile?: string
}

const SHARED_CSS_PREFIX = 'assets/css/shared/'

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function normalizeSourcePath(filePath: string): string {
  const posix = path.resolve(filePath).replace(/\\/g, '/')
  return /^[A-Z]:\//.test(posix) ? `${posix[0]!.toLowerCase()}${posix.slice(1)}` : posix
}

function formatSegmentLabel(
  fileName: string,
  sourceFile: string | undefined,
  rootDir: string,
): string {
  if (!sourceFile) return fileName
  const absRoot = path.resolve(rootDir)
  const absSource = path.resolve(sourceFile)
  const rel = path.relative(absRoot, absSource).replace(/\\/g, '/')
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel
  }
  const norm = absSource.replace(/\\/g, '/')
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
    const pageOwnFile = route.styleFileName ?? `assets/css/pages/${route.pagePrefix}.css`
    const list: CssSegment[] = [...prefixSegments]
    for (const style of result.styles) {
      if (style.code.trim().length === 0) continue
      const isPageOwn = style.fileName === pageOwnFile
      const isShared = !isPageOwn && style.fileName.startsWith(SHARED_CSS_PREFIX)
      const layer: CssLayerKind = isPageOwn ? 'page' : isShared ? 'shared' : 'component'
      const normSource = style.sourceFile ? normalizeSourcePath(style.sourceFile) : style.fileName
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
