import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation, PageRoute } from '../../types.js'
import { DEFAULT_LAYOUT_PATHS } from '../build/layout-paths.js'
import { DEFAULT_BUILD_CONCURRENCY, mapWithConcurrency } from '../dep-graph/concurrency.js'

export interface StyleAssetEntry {
  code: string
  sourceFile?: string
}

const SHARED_CSS_PREFIX = DEFAULT_LAYOUT_PATHS.cssSharedPrefix

function canReuseByRawCode(existing: StyleAssetEntry, incoming: StyleAssetEntry): boolean {
  if (existing.code !== incoming.code) return false
  if (
    existing.sourceFile &&
    incoming.sourceFile &&
    normalizeFsPath(existing.sourceFile) !== normalizeFsPath(incoming.sourceFile) &&
    incoming.code.includes('@import')
  ) {
    return false
  }
  return true
}

function allocateSharedStyleBySource(
  baseFileName: string,
  entry: StyleAssetEntry,
  stylesByFile: Map<string, StyleAssetEntry>,
  sharedBySource: Map<string, string>,
): string {
  const sourceKey = normalizeFsPath(entry.sourceFile!)
  const existingName = sharedBySource.get(sourceKey)
  if (existingName) return existingName

  let candidate = baseFileName
  let suffix = 2
  while (stylesByFile.has(candidate)) {
    const claimed = stylesByFile.get(candidate)
    if (claimed?.sourceFile && normalizeFsPath(claimed.sourceFile) === sourceKey) {
      sharedBySource.set(sourceKey, candidate)
      return candidate
    }
    candidate = baseFileName.replace(/\.css$/, `-${suffix++}.css`)
  }
  stylesByFile.set(candidate, entry)
  sharedBySource.set(sourceKey, candidate)
  return candidate
}

function allocateStyleFileName(
  baseFileName: string,
  entry: StyleAssetEntry,
  stylesByFile: Map<string, StyleAssetEntry>,
  variantByBaseAndCode: Map<string, Map<string, string>>,
  sharedBySource?: Map<string, string>,
): string {
  if (sharedBySource && entry.sourceFile && baseFileName.startsWith(SHARED_CSS_PREFIX)) {
    return allocateSharedStyleBySource(baseFileName, entry, stylesByFile, sharedBySource)
  }
  const existing = stylesByFile.get(baseFileName)
  if (!existing) {
    stylesByFile.set(baseFileName, entry)
    let variants = variantByBaseAndCode.get(baseFileName)
    if (!variants) {
      variants = new Map()
      variantByBaseAndCode.set(baseFileName, variants)
    }
    variants.set(entry.code, baseFileName)
    return baseFileName
  }
  if (canReuseByRawCode(existing, entry)) {
    return baseFileName
  }

  let variants = variantByBaseAndCode.get(baseFileName)
  if (!variants) {
    variants = new Map([[existing.code, baseFileName]])
    variantByBaseAndCode.set(baseFileName, variants)
  }
  const matched = variants.get(entry.code)
  if (matched) {
    const matchedEntry = stylesByFile.get(matched)
    if (matchedEntry && canReuseByRawCode(matchedEntry, entry)) {
      return matched
    }
  }

  let suffix = 2
  let candidate = baseFileName.replace(/\.css$/, `-${suffix}.css`)
  while (stylesByFile.has(candidate)) {
    const claimed = stylesByFile.get(candidate)
    if (claimed && canReuseByRawCode(claimed, entry)) {
      variants.set(entry.code, candidate)
      return candidate
    }
    candidate = baseFileName.replace(/\.css$/, `-${++suffix}.css`)
  }
  stylesByFile.set(candidate, entry)
  variants.set(entry.code, candidate)
  return candidate
}

/**
 * Recompile only the routes whose `usedFiles` contain a component whose identity
 * was canonicalized after discovering cross-page basename collisions.
 */
export async function recompileCollidingRoutes(
  compiledList: CachedPageCompilation[],
  changedFiles: ReadonlySet<string>,
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>,
  concurrency = DEFAULT_BUILD_CONCURRENCY,
): Promise<void> {
  if (changedFiles.size === 0) return
  const affectedIndices: number[] = []
  for (let i = 0; i < compiledList.length; i++) {
    const item = compiledList[i]!
    if (item.result.usedFiles.some((f) => changedFiles.has(normalizeFsPath(f)))) {
      affectedIndices.push(i)
    }
  }
  if (affectedIndices.length === 0) return
  const recompiled = await mapWithConcurrency(affectedIndices, concurrency, (idx) =>
    compileRoute(compiledList[idx]!.route),
  )
  for (let j = 0; j < affectedIndices.length; j++) {
    compiledList[affectedIndices[j]!] = recompiled[j]!
  }
}

/**
 * Defensive dev-mode CSS deduplication: if two distinct cached pages ever emit different
 * component CSS under the same logical `fileName`, disambiguate the newly compiled page's
 * CSS filename with a sequential suffix so virtual dev CSS serving never returns stale styles.
 */
export function resolveDevComponentStyleVariants(
  compiled: CachedPageCompilation,
  cachedPages: Iterable<CachedPageCompilation>,
): void {
  const stylesByFile = new Map<string, StyleAssetEntry>()
  const variantByBaseAndCode = new Map<string, Map<string, string>>()
  const sharedBySource = new Map<string, string>()

  for (const entry of cachedPages) {
    if (entry.route.htmlFileName === compiled.route.htmlFileName) continue
    const entryPageCss = `${DEFAULT_LAYOUT_PATHS.cssPagesPrefix}${entry.route.pagePrefix}.css`
    for (const style of entry.result.styles) {
      if (style.code.trim().length === 0 || style.fileName === entryPageCss) continue
      if (!stylesByFile.has(style.fileName)) {
        stylesByFile.set(style.fileName, { code: style.code, sourceFile: style.sourceFile })
      }
      if (style.sourceFile && style.fileName.startsWith(SHARED_CSS_PREFIX)) {
        sharedBySource.set(normalizeFsPath(style.sourceFile), style.fileName)
        continue
      }
      const baseName = style.baseFileName ?? style.fileName
      let variants = variantByBaseAndCode.get(baseName)
      if (!variants) {
        variants = new Map()
        variantByBaseAndCode.set(baseName, variants)
      }
      if (!variants.has(style.code)) {
        variants.set(style.code, style.fileName)
      }
    }
  }

  const pageCssFile = `${DEFAULT_LAYOUT_PATHS.cssPagesPrefix}${compiled.route.pagePrefix}.css`
  let remapped = false
  const updatedStyles = compiled.result.styles.map((style) => {
    if (style.code.trim().length === 0 || style.fileName === pageCssFile) return style
    const origBase = style.baseFileName ?? style.fileName
    const assigned = allocateStyleFileName(
      origBase,
      { code: style.code, sourceFile: style.sourceFile },
      stylesByFile,
      variantByBaseAndCode,
      sharedBySource,
    )
    const nextBase = assigned !== origBase ? origBase : undefined
    if (assigned !== style.fileName || nextBase !== style.baseFileName) {
      remapped = true
      return {
        fileName: assigned,
        code: style.code,
        ...(style.sourceFile ? { sourceFile: style.sourceFile } : {}),
        ...(nextBase ? { baseFileName: nextBase } : {}),
      }
    }
    return style
  })
  if (remapped) {
    compiled.result.styles = updatedStyles
  }
}
