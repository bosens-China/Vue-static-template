import path from 'node:path'
import {
  VueStaticCompileError,
  analyzeEntryRequiredProps,
  findMissingRequiredProps,
  type CompileDiagnostic,
  type RequiredPropsInfo,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { normalizeFsPath } from '../../path-utils.js'
import type { PageRoute } from '../../types.js'
import { emitCompileWarnings } from '../helpers/dev-css.js'

export interface CheckViteRoutePropsParams {
  route: PageRoute
  resolvedConfig: ResolvedConfig
  resolver: StaticDataResolver
  strictProps?: boolean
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
  const { route, resolvedConfig, resolver, strictProps, emittedWarnings, requiredPropsCache } =
    params
  const cacheKey = normalizeFsPath(path.resolve(route.entryFile))

  let info = requiredPropsCache.get(cacheKey)
  if (!info) {
    let source: string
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

  const relEntry = toProjectRelPath(resolvedConfig.root, route.entryFile)
  const pathsSuffix = route.pathsFile
    ? ` (from ${toProjectRelPath(resolvedConfig.root, route.pathsFile)})`
    : ''

  const diagnostics: CompileDiagnostic[] = missing.map((propName) => ({
    code: 'MISSING_REQUIRED_PROP',
    file: route.entryFile,
    ...(info.callLine !== undefined ? { line: info.callLine } : {}),
    ...(info.callColumn !== undefined ? { column: info.callColumn } : {}),
    message: `Required prop "${propName}" is missing for route "${route.routePath}" in ${relEntry}${pathsSuffix}.`,
  }))

  if (strictProps === true) {
    throw new VueStaticCompileError(diagnostics[0]!)
  }

  emitCompileWarnings(diagnostics, emittedWarnings, resolvedConfig)
  return diagnostics
}
