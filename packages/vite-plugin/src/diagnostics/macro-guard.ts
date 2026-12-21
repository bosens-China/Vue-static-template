import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  extractOxcModuleMetadata,
  findCompileOnlyMacroImports,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { parseSync } from 'vite'
import { normalizeFsPath } from '../path-utils.js'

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

  const forbidden = findCompileOnlyMacroImports(extractOxcModuleMetadata(code, res.module).imports)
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
      message:
        `Compile-time macro ${names} cannot be imported in non-.vue module "${displayPath}". ` +
        `\`useId\`, \`useTemplateRef\`, \`usePage\`, \`href\`, and \`definePageMeta\` only work inside .vue <script setup> blocks; pass resolved values or element refs into external composables instead.`,
    },
    code,
  )
  onDiagnostic?.(diagnostic)
  throw new VueStaticCompileError(diagnostic)
}
