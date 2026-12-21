import path from 'node:path'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  VueStaticCompileError,
  enrichCompileDiagnostic,
  extractOxcModuleMetadata,
  findCompileOnlyMacroImports,
  type CompileDiagnostic,
  type ScannedStaticImport,
} from '@vue-static-template/core'
import { parseSync } from 'vite'
import { normalizeFsPath } from '../path-utils.js'

/** 1-based `line`/`column` of the first runtime import of a compile-time-only macro, if any. */
export function locateCompileOnlyMacroImport(
  code: string,
  imports: readonly ScannedStaticImport[],
): { line: number; column: number } | null {
  const offending = imports.find(
    (imp) =>
      !imp.isTypeOnly &&
      FRAMEWORK_MACRO_SOURCES.has(imp.source) &&
      imp.named.some((name) => COMPILE_TIME_ONLY_SYMBOLS.has(name)),
  )
  if (!offending) return null
  const before = code.slice(0, offending.sourceStart)
  return {
    line: before.split('\n').length,
    column: offending.sourceStart - before.lastIndexOf('\n'),
  }
}

/** Reject runtime imports of `.vue`-only compile-time macros in external `.ts`/`.js` browser modules. */
export function assertNoExternalCompileOnlyMacroImports(
  code: string,
  id: string,
  root?: string,
  onDiagnostic?: (diagnostic: CompileDiagnostic) => void,
): void {
  const cleanId = id.split('?')[0] ?? id
  const ext = path.extname(cleanId).toLowerCase()
  const lang = ext === '.tsx' ? 'tsx' : ext === '.jsx' ? 'jsx' : ext.includes('ts') ? 'ts' : 'js'
  const res = parseSync(cleanId || 'module.ts', code, {
    lang,
    sourceType: 'module',
    preserveParens: false,
  })
  if (res.errors.length > 0) return

  const imports = extractOxcModuleMetadata(code, res.module).imports
  const forbidden = findCompileOnlyMacroImports(imports)
  if (forbidden.length === 0) return

  const displayPath = root
    ? normalizeFsPath(path.relative(root, cleanId))
    : normalizeFsPath(cleanId)
  const names = forbidden.map((n) => `\`${n}\``).join(', ')
  const diagnostic = enrichCompileDiagnostic(
    {
      code: 'EXTERNAL_COMPILE_ONLY_MACRO',
      severity: 'error',
      file: cleanId || displayPath,
      ...(locateCompileOnlyMacroImport(code, imports) ?? {}),
      message:
        `Compile-time macro ${names} cannot be imported in non-.vue module "${displayPath}". ` +
        `\`useId\`, \`useTemplateRef\`, \`usePage\`, \`href\`, and \`definePageMeta\` only work inside .vue <script setup> blocks; pass resolved values or element refs into external composables instead.`,
    },
    code,
  )
  onDiagnostic?.(diagnostic)
  throw new VueStaticCompileError(diagnostic)
}
