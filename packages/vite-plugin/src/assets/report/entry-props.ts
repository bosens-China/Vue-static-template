import path from 'node:path'
import {
  VueStaticCompileError,
  analyzeEntryRequiredProps,
  enrichCompileDiagnostic,
  findMissingRequiredProps,
  type CompileDiagnostic,
  type RequiredPropsInfo,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { PageRoute, VueStaticPluginOptions } from '../../types.js'
import { emitCompileWarnings } from '../helpers/dev-css.js'

export interface CheckViteRoutePropsParams {
  route: PageRoute
  resolvedConfig: ResolvedConfig
  resolver: StaticDataResolver
  strictProps?: boolean
  pluginOptions?: VueStaticPluginOptions
  emittedWarnings: Set<string>
  requiredPropsCache: Map<string, RequiredPropsInfo>
}

function toProjectRelPath(root: string, absFile: string): string {
  const rel = path.relative(root, absFile)
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return normalizeFsPath(rel)
  }
  return normalizeFsPath(absFile)
}

export function checkViteRouteRequiredProps(
  params: CheckViteRoutePropsParams,
): CompileDiagnostic[] {
  const {
    route,
    resolvedConfig,
    resolver,
    strictProps,
    pluginOptions,
    emittedWarnings,
    requiredPropsCache,
  } = params
  const effectiveOptions: VueStaticPluginOptions = pluginOptions ?? { strictProps }
  const severity = resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'warn', effectiveOptions)
  if (severity === 'off') return []

  const cacheKey = normalizeFsPath(path.resolve(route.entryFile))
  let source: string | undefined

  let info = requiredPropsCache.get(cacheKey)
  if (!info) {
    try {
      source = resolver.readFile(route.entryFile)
    } catch {
      return []
    }
    info = analyzeEntryRequiredProps(source, route.entryFile, resolver)
    requiredPropsCache.set(cacheKey, info)
  }

  const missing = findMissingRequiredProps(info.requiredPropNames, route.props, ['rootPrefix'])
  if (missing.length === 0) return []

  if (source === undefined) {
    try {
      source = resolver.readFile(route.entryFile)
    } catch {
      source = undefined
    }
  }

  const relEntry = toProjectRelPath(resolvedConfig.root, route.entryFile)
  const pathsSuffix = route.pathsFile
    ? ` (from ${toProjectRelPath(resolvedConfig.root, route.pathsFile)})`
    : ''

  const diagnostics: CompileDiagnostic[] = missing.map((propName) =>
    enrichCompileDiagnostic(
      {
        code: 'MISSING_REQUIRED_PROP',
        severity,
        file: route.entryFile,
        ...(info.callLine !== undefined ? { line: info.callLine } : {}),
        ...(info.callColumn !== undefined ? { column: info.callColumn } : {}),
        message: `Required prop "${propName}" is missing for route "${route.routePath}" in ${relEntry}${pathsSuffix}.`,
      },
      source,
    ),
  )

  if (severity === 'error') {
    effectiveOptions.onDiagnostic?.(diagnostics[0]!)
    throw new VueStaticCompileError(diagnostics[0]!)
  }

  emitCompileWarnings(diagnostics, emittedWarnings, resolvedConfig, effectiveOptions)
  return diagnostics
}
