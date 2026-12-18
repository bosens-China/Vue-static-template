import crypto from 'node:crypto'
import type { CachedPageCompilation, PageRoute } from '../../types.js'

export interface StyleAssetEntry {
  code: string
  sourceFile?: string
}

function shortCssHash(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex').slice(0, 8)
}

function normalizeComponentFilePath(filePath: string): string {
  const posix = filePath.replace(/\\/g, '/')
  return /^[A-Z]:\//.test(posix) ? `${posix[0]!.toLowerCase()}${posix.slice(1)}` : posix
}

function allocateStyleFileName(
  baseFileName: string,
  entry: StyleAssetEntry,
  stylesByFile: Map<string, StyleAssetEntry>,
  variantByBaseAndCode: Map<string, Map<string, string>>,
): string {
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
  if (existing.code === entry.code) {
    return baseFileName
  }

  let variants = variantByBaseAndCode.get(baseFileName)
  if (!variants) {
    variants = new Map([[existing.code, baseFileName]])
    variantByBaseAndCode.set(baseFileName, variants)
  }
  const matched = variants.get(entry.code)
  if (matched) {
    return matched
  }

  const hash = shortCssHash(entry.code)
  let candidate = baseFileName.replace(/\.css$/, `-${hash}.css`)
  let suffix = 2
  while (stylesByFile.has(candidate) && stylesByFile.get(candidate)?.code !== entry.code) {
    candidate = baseFileName.replace(/\.css$/, `-${hash}-${suffix++}.css`)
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
): Promise<void> {
  if (changedFiles.size === 0) return
  for (let i = 0; i < compiledList.length; i++) {
    const item = compiledList[i]!
    const affected = item.result.usedFiles.some((f) =>
      changedFiles.has(normalizeComponentFilePath(f)),
    )
    if (affected) {
      compiledList[i] = await compileRoute(item.route)
    }
  }
}

/**
 * Collect component and page CSS across all compiled routes.
 * If two component styles ever share the same logical `fileName` with different CSS `code`,
 * allocate a deterministic content-hashed filename and rewrite the page's style entry so
 * neither page's CSS is silently overwritten.
 */
export function collectDeduplicatedComponentStyles(
  compiledList: readonly CachedPageCompilation[],
): {
  allComponentStyles: Map<string, StyleAssetEntry>
  pageOwnStyles: Map<string, StyleAssetEntry>
} {
  const allComponentStyles = new Map<string, StyleAssetEntry>()
  const pageOwnStyles = new Map<string, StyleAssetEntry>()
  const variantByBaseAndCode = new Map<string, Map<string, string>>()

  for (const compiled of compiledList) {
    const pageCssFile = `assets/css/pages/${compiled.route.pagePrefix}.css`
    let remapped = false
    const updatedStyles = compiled.result.styles.map((style) => {
      if (style.code.trim().length === 0) return style
      const entry: StyleAssetEntry = { code: style.code, sourceFile: style.sourceFile }
      if (style.fileName === pageCssFile) {
        pageOwnStyles.set(compiled.route.htmlFileName, entry)
        return style
      }
      const assigned = allocateStyleFileName(
        style.fileName,
        entry,
        allComponentStyles,
        variantByBaseAndCode,
      )
      if (assigned !== style.fileName) {
        remapped = true
        return { ...style, fileName: assigned }
      }
      return style
    })
    if (remapped) {
      compiled.result.styles = updatedStyles
    }
  }

  return { allComponentStyles, pageOwnStyles }
}

/**
 * Defensive dev-mode CSS deduplication: if two distinct cached pages ever emit different
 * component CSS under the same logical `fileName`, disambiguate the newly compiled page's
 * CSS filename with a content hash so virtual dev CSS serving never returns stale styles.
 */
export function resolveDevComponentStyleVariants(
  compiled: CachedPageCompilation,
  cachedPages: Iterable<CachedPageCompilation>,
): void {
  const stylesByFile = new Map<string, StyleAssetEntry>()
  const variantByBaseAndCode = new Map<string, Map<string, string>>()

  for (const entry of cachedPages) {
    if (entry.route.htmlFileName === compiled.route.htmlFileName) continue
    const entryPageCss = `assets/css/pages/${entry.route.pagePrefix}.css`
    for (const style of entry.result.styles) {
      if (style.code.trim().length === 0 || style.fileName === entryPageCss) continue
      if (!stylesByFile.has(style.fileName)) {
        stylesByFile.set(style.fileName, { code: style.code, sourceFile: style.sourceFile })
      }
      const baseName = style.fileName.replace(/-[0-9a-f]{8}(?:-\d+)?\.css$/, '.css')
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

  const pageCssFile = `assets/css/pages/${compiled.route.pagePrefix}.css`
  let remapped = false
  const updatedStyles = compiled.result.styles.map((style) => {
    if (style.code.trim().length === 0 || style.fileName === pageCssFile) return style
    const assigned = allocateStyleFileName(
      style.fileName,
      { code: style.code, sourceFile: style.sourceFile },
      stylesByFile,
      variantByBaseAndCode,
    )
    if (assigned !== style.fileName) {
      remapped = true
      return { ...style, fileName: assigned }
    }
    return style
  })
  if (remapped) {
    compiled.result.styles = updatedStyles
  }
}
