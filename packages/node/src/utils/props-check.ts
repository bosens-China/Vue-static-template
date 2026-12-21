import path from 'node:path'
import {
  VueStaticCompileError,
  analyzeEntryRequiredProps,
  findMissingRequiredProps,
  validateEntryRequiredProps,
  type CompileDiagnostic,
  type PageMeta,
  type RequiredPropsInfo,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { NodeCompileOptions } from '../types.js'

export interface CheckNodeEntryPropsParams {
  absEntry: string
  rootDir: string
  inlineSource?: string
  props?: Record<string, unknown>
  resolver: StaticDataResolver
  requiredPropsCache?: Map<string, RequiredPropsInfo>
  trackedUsedFiles?: Set<string>
  strictProps?: boolean
  onWarn?: (message: string, diagnostic: CompileDiagnostic) => void
}

function formatDisplayFile(absEntry: string, rootDir: string): string {
  const rel = path.relative(rootDir, absEntry)
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel.split(path.sep).join('/')
  }
  return absEntry.replace(/\\/g, '/')
}

export function checkNodeEntryRequiredProps(
  params: CheckNodeEntryPropsParams,
): CompileDiagnostic[] {
  const {
    absEntry,
    rootDir,
    inlineSource,
    props,
    resolver,
    requiredPropsCache,
    trackedUsedFiles,
    strictProps,
    onWarn,
  } = params
  const displayFile = formatDisplayFile(absEntry, rootDir)

  let diagnostics: CompileDiagnostic[]
  if (inlineSource === undefined && requiredPropsCache) {
    let info = requiredPropsCache.get(absEntry)
    if (!info) {
      let source: string
      try {
        source = resolver.readFile(absEntry)
      } catch {
        return []
      }
      info = analyzeEntryRequiredProps(source, absEntry, resolver)
      requiredPropsCache.set(absEntry, info)
    } else if (trackedUsedFiles) {
      trackedUsedFiles.add(path.resolve(absEntry))
      for (const dep of info.typeDependencies) trackedUsedFiles.add(path.resolve(dep))
    }
    const missing = findMissingRequiredProps(info.requiredPropNames, props, ['rootPrefix'])
    diagnostics = missing.map((propName) => ({
      code: 'MISSING_REQUIRED_PROP',
      file: absEntry,
      ...(info.callLine !== undefined ? { line: info.callLine } : {}),
      ...(info.callColumn !== undefined ? { column: info.callColumn } : {}),
      message: `Required prop "${propName}" is missing in ${displayFile}.`,
    }))
  } else {
    let source: string
    if (inlineSource !== undefined) {
      source = inlineSource
    } else {
      try {
        source = resolver.readFile(absEntry)
      } catch {
        return []
      }
    }
    diagnostics = validateEntryRequiredProps({
      source,
      filePath: absEntry,
      displayFile,
      props,
      implicitProps: ['rootPrefix'],
      resolver,
    })
  }
  if (diagnostics.length === 0) return []

  if (strictProps === true) {
    throw new VueStaticCompileError(diagnostics[0]!)
  }

  const warnFn = onWarn ?? ((msg: string) => console.warn(msg))
  for (const diag of diagnostics) {
    warnFn(`[${diag.code}] ${diag.message}`, diag)
  }
  return diagnostics
}

export function mergeNodeCompileWarnings(
  entryDiagnostics: readonly CompileDiagnostic[],
  compiledWarnings: readonly CompileDiagnostic[] | undefined,
  onWarn?: (message: string, diagnostic: CompileDiagnostic) => void,
): CompileDiagnostic[] | undefined {
  if (onWarn && compiledWarnings) {
    for (const diag of compiledWarnings) {
      onWarn(`[${diag.code}] ${diag.message}`, diag)
    }
  }
  const combined = [...entryDiagnostics, ...(compiledWarnings ?? [])]
  return combined.length > 0 ? combined : undefined
}

export function mergeMetaOverrides(base?: PageMeta, overrides?: PageMeta): PageMeta | undefined {
  if (!base && !overrides) return undefined
  const merged: PageMeta = { ...base, ...overrides }
  if (base?.meta || overrides?.meta) merged.meta = { ...base?.meta, ...overrides?.meta }
  if (base?.links && overrides?.links) merged.links = [...base.links, ...overrides.links]
  else if (overrides?.links ?? base?.links)
    merged.links = [...(overrides?.links ?? base?.links ?? [])]
  return merged
}

export function mergeCompileOptions<T extends NodeCompileOptions>(
  base: NodeCompileOptions,
  overrides?: T,
): T {
  if (!overrides) return { ...base } as T
  const merged: NodeCompileOptions = { ...base, ...overrides }
  if (base.props || overrides.props) merged.props = { ...base.props, ...overrides.props }
  if (base.alias || overrides.alias) merged.alias = { ...base.alias, ...overrides.alias }
  if (base.htmlAttrs || overrides.htmlAttrs) {
    merged.htmlAttrs = { ...base.htmlAttrs, ...overrides.htmlAttrs }
  }
  if (base.pageContext || overrides.pageContext) {
    merged.pageContext = { ...base.pageContext, ...overrides.pageContext }
  }
  const metaOverride = mergeMetaOverrides(base.metaOverride, overrides.metaOverride)
  if (metaOverride) merged.metaOverride = metaOverride
  return merged as T
}

export function resolvePageEntryScripts(
  scripts: Array<{ fileName: string }>,
  explicitScriptFileName?: string,
  pagePrefix?: string,
): string[] {
  if (scripts.length === 0) return []
  const norm = (fp: string): string => fp.replace(/\\/g, '/').replace(/^\/+/, '')
  const expectedPageScript = norm(
    explicitScriptFileName ||
      `assets/js/pages/${pagePrefix ? pagePrefix.replace(/^\/+|\/+$/g, '') : 'index'}.js`,
  )
  const matched = scripts
    .map((s) => norm(s.fileName))
    .filter(
      (fileName) =>
        fileName === expectedPageScript ||
        (!fileName.startsWith('assets/js/components/') &&
          !fileName.startsWith('assets/js/composables/') &&
          !fileName.startsWith('assets/js/utils/')),
    )
  return matched.length > 0 ? matched : [norm(scripts[0]!.fileName)]
}
