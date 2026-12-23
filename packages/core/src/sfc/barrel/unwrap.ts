import type { ImportDeclaration, ImportSpecifier } from 'oxc-parser'
import { getImportedSpecifierName } from '../../macros.js'
import type { StaticDataResolver } from '../../types.js'
import { parseScriptAst } from '../../utils/ast.js'
import { posixDirname, posixRelative } from '../../utils/path.js'
import type { ComponentImportInfo } from '../script-props.js'

const JS_TS_MODULE_RE = /\.(?:[cm]?[jt]s)$/i
const DTS_MODULE_RE = /\.d\.[cm]?ts$/i

export interface BarrelUnwrapResult {
  barrelPath: string
  components: ComponentImportInfo[]
  unwrappedLocalNames: Set<string>
  allRuntimeSpecifiersUnwrapped: boolean
}

function toRelativeOrResolvedSpecifier(importerPath: string, targetPath: string): string {
  const impNorm = importerPath.replace(/\\/g, '/')
  const tgtNorm = targetPath.replace(/\\/g, '/')
  if (impNorm.startsWith('/') === tgtNorm.startsWith('/')) {
    const rel = posixRelative(posixDirname(impNorm), tgtNorm)
    if (rel) return rel.startsWith('.') ? rel : `./${rel}`
  }
  return tgtNorm
}

function extractSingleLevelDefaultReExports(barrelSource: string): Map<string, string> | null {
  const parsed = parseScriptAst(barrelSource, false)
  if (parsed.error) return null

  const localDefaultImports = new Map<string, string>()
  const exportToRawSource = new Map<string, string>()

  for (const stmt of parsed.program.body) {
    if (stmt.type === 'ImportDeclaration') {
      if (stmt.importKind === 'type') continue
      const src = stmt.source.value
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportDefaultSpecifier') {
          localDefaultImports.set(spec.local.name, src)
        } else if (
          spec.type === 'ImportSpecifier' &&
          spec.importKind !== 'type' &&
          getImportedSpecifierName(spec.imported) === 'default'
        ) {
          localDefaultImports.set(spec.local.name, src)
        }
      }
      continue
    }

    if (stmt.type !== 'ExportNamedDeclaration' || stmt.exportKind === 'type') continue

    if (stmt.source) {
      const src = stmt.source.value
      for (const spec of stmt.specifiers) {
        if (spec.exportKind === 'type') continue
        const localName = getImportedSpecifierName(spec.local)
        if (localName !== 'default') continue
        const exportedName = getImportedSpecifierName(spec.exported)
        exportToRawSource.set(exportedName, src)
      }
    } else if (!stmt.declaration) {
      for (const spec of stmt.specifiers) {
        if (spec.exportKind === 'type') continue
        const localName = getImportedSpecifierName(spec.local)
        const rawSrc = localDefaultImports.get(localName)
        if (!rawSrc) continue
        const exportedName = getImportedSpecifierName(spec.exported)
        exportToRawSource.set(exportedName, rawSrc)
      }
    }
  }

  return exportToRawSource
}

export function tryUnwrapBarrelComponentImports(params: {
  stmt: ImportDeclaration
  importerPath: string
  resolvedTarget: string | null
  resolver: StaticDataResolver
}): BarrelUnwrapResult | null {
  const { stmt, importerPath, resolvedTarget, resolver } = params

  const namedRuntimeSpecs: ImportSpecifier[] = []
  let hasOtherRuntimeSpecifier = false
  for (const spec of stmt.specifiers) {
    if (spec.type === 'ImportSpecifier') {
      if (spec.importKind !== 'type') namedRuntimeSpecs.push(spec)
    } else {
      hasOtherRuntimeSpecifier = true
    }
  }

  if (namedRuntimeSpecs.length === 0) return null

  const specifier = stmt.source.value
  const barrelPath =
    resolvedTarget ??
    resolver.resolveImport(specifier, importerPath) ??
    resolver.resolvePackageEntry?.(specifier, importerPath)
  if (!barrelPath || !JS_TS_MODULE_RE.test(barrelPath) || DTS_MODULE_RE.test(barrelPath)) {
    return null
  }

  let barrelSource: string
  try {
    barrelSource = resolver.readFile(barrelPath)
  } catch {
    return null
  }

  // Package entries can be large bundles; only parse the ones that mention an SFC.
  if (!barrelSource.includes('.vue')) return null
  const exportMap = extractSingleLevelDefaultReExports(barrelSource)
  if (!exportMap || exportMap.size === 0) return null

  const components: ComponentImportInfo[] = []
  const unwrappedLocalNames = new Set<string>()
  let unmatchedNamedCount = 0

  for (const spec of namedRuntimeSpecs) {
    const importedName = getImportedSpecifierName(spec.imported)
    const rawSource = exportMap.get(importedName)
    if (!rawSource) {
      unmatchedNamedCount++
      continue
    }
    const resolvedVue = resolver.resolveImport(rawSource, barrelPath)
    if (!resolvedVue || !resolvedVue.endsWith('.vue')) {
      unmatchedNamedCount++
      continue
    }
    components.push({
      localName: spec.local.name,
      specifier: toRelativeOrResolvedSpecifier(importerPath, resolvedVue),
      resolvedPath: resolvedVue,
    })
    unwrappedLocalNames.add(spec.local.name)
  }

  if (components.length === 0) return null

  return {
    barrelPath,
    components,
    unwrappedLocalNames,
    allRuntimeSpecifiersUnwrapped: unmatchedNamedCount === 0 && !hasOtherRuntimeSpecifier,
  }
}

export function applyBarrelComponentUnwrap(
  stmt: ImportDeclaration,
  importerPath: string,
  resolvedTarget: string | null,
  resolver: StaticDataResolver | null | undefined,
  target: {
    componentImports: Map<string, ComponentImportInfo>
    typeDependencyFiles: string[]
  },
): BarrelUnwrapResult | null {
  if (!resolver || stmt.source.value.endsWith('.json')) return null
  const unwrapped = tryUnwrapBarrelComponentImports({
    stmt,
    importerPath,
    resolvedTarget,
    resolver,
  })
  if (!unwrapped) return null
  for (const comp of unwrapped.components) target.componentImports.set(comp.localName, comp)
  if (!target.typeDependencyFiles.includes(unwrapped.barrelPath)) {
    target.typeDependencyFiles.push(unwrapped.barrelPath)
  }
  return unwrapped
}
