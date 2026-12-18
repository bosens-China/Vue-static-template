import { transform } from 'sucrase'

const EMPTY_NAMED_IMPORT_RE =
  /^[ \t]*import[ \t]+\{\s*\}[ \t]+from[ \t]+(['"][^'"]+['"])[ \t]*;?[ \t]*$/gm
const DEFAULT_WITH_EMPTY_NAMED_IMPORT_RE =
  /^([ \t]*import[ \t]+[^\s{,'"]+)[ \t]*,[ \t]*\{\s*\}([ \t]+from[ \t]+['"][^'"]+['"])/gm
const TRAILING_COMMA_IMPORT_RE =
  /^([ \t]*import\b[^{;\n]*\{[^}]*?)[ \t]*,[ \t]*\}([ \t]+from[ \t]+['"][^'"]+['"])/gm
const EMPTY_EXPORT_RE = /^[ \t]*export[ \t]*\{\s*\}[ \t]*;?[ \t]*$/gm

/**
 * Strip TypeScript syntax in browser environments via `sucrase`.
 * Uses `keepUnusedImports: true` to match Node's `oxc-transform`
 * (`onlyRemoveTypeImports: true`) when stripping standalone import lines,
 * and cleans up empty/trailing-comma named import lists left by erased `type` specifiers.
 */
export function stripTypeScriptBrowser(code: string, filename = 'component.ts'): string {
  const trimmed = code.trim()
  if (!trimmed) return ''

  let transformed: string
  try {
    transformed = transform(code, {
      transforms: ['typescript'],
      disableESTransforms: true,
      keepUnusedImports: true,
      filePath: filename,
    }).code
  } catch {
    return trimmed
  }

  let normalized = transformed
    .replace(TRAILING_COMMA_IMPORT_RE, '$1 }$2')
    .replace(EMPTY_EXPORT_RE, '')

  if (/\btype\b/.test(code)) {
    normalized = normalized
      .replace(EMPTY_NAMED_IMPORT_RE, '')
      .replace(DEFAULT_WITH_EMPTY_NAMED_IMPORT_RE, '$1$2')
  }

  return normalized.replace(/\n{3,}/g, '\n\n').trim()
}
