import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
  type CompiledAsset,
  type DiagnosticLocation,
  type OwnerStackFrame,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { resolveDiagnosticSeverity } from '../../diagnostics/index.js'
import { normalizeFsPath } from '../../path-utils.js'
import type { CachedPageCompilation, VueStaticPluginOptions } from '../../types.js'
import {
  analyzeSiteClientJs,
  filterLeafOwnerChains,
  hasCompiledPageClientJs,
  type PageClientJsReport,
  type SiteClientJsAnalysis,
} from './client-js.js'

export { hasCompiledPageClientJs }

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function globToRegExp(glob: string): RegExp {
  let regex = '^'
  let i = 0
  while (i < glob.length) {
    if (glob.startsWith('/**/', i)) {
      regex += '(?:\\/|\\/.+\\/)'
      i += 4
      continue
    }
    if (i === 0 && glob.startsWith('**/', i)) {
      regex += '(?:.+\\/)?'
      i += 3
      continue
    }
    if (glob.slice(i) === '/**') {
      regex += '(?:\\/.*)?'
      i += 3
      continue
    }
    if (glob.startsWith('**', i)) {
      regex += '.*'
      i += 2
      continue
    }
    const ch = glob[i]!
    if (ch === '*') {
      regex += '[^/]*'
    } else if (ch === '?') {
      regex += '[^/]'
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regex += `\\${ch}`
    } else {
      regex += ch
    }
    i++
  }
  regex += '$'
  return new RegExp(regex)
}

export function matchesStrictStaticPattern(
  page: Pick<
    PageClientJsReport,
    'htmlFileName' | 'routePath' | 'pagePrefix' | 'routePattern' | 'logicalRoutePath'
  >,
  rawPattern: string,
): boolean {
  const trimmed = rawPattern.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (!trimmed) return false
  if (trimmed === '/') {
    return (
      page.routePath === '/' ||
      page.htmlFileName === 'index.html' ||
      page.logicalRoutePath === '/' ||
      page.routePattern === '/'
    )
  }

  const normalized = trimmed.endsWith('/') ? `${trimmed.slice(0, -1)}/**` : trimmed
  const stripped = normalized.replace(/^\/+/, '')
  const reFull = globToRegExp(normalized)
  const reStripped = globToRegExp(stripped)

  const candidates = [
    page.htmlFileName,
    page.routePath,
    page.routePath.replace(/^\/+/, ''),
    page.pagePrefix,
    `${page.pagePrefix}.html`,
  ]
  if (page.logicalRoutePath) {
    const cleanLogical = page.logicalRoutePath.replace(/^\/+/, '')
    candidates.push(page.logicalRoutePath, cleanLogical)
    if (page.logicalRoutePath === '/') candidates.push('index.html')
    else if (cleanLogical && !cleanLogical.endsWith('/')) candidates.push(`${cleanLogical}.html`)
  }
  if (page.routePattern) {
    candidates.push(page.routePattern, page.routePattern.replace(/^\/+/, ''))
  }
  return candidates.some((c) => c.length > 0 && (reFull.test(c) || reStripped.test(c)))
}

export function findStrictStaticViolations(
  analysis: SiteClientJsAnalysis,
  strictStatic: VueStaticPluginOptions['strictStatic'],
): PageClientJsReport[] {
  if (!strictStatic) return []
  if (strictStatic === true) {
    return analysis.pages.filter((page) => page.hasClientJs)
  }
  if (strictStatic.length === 0) return []
  return analysis.pages.filter(
    (page) =>
      page.hasClientJs && strictStatic.some((pattern) => matchesStrictStaticPattern(page, pattern)),
  )
}

function formatPageAttributionLines(page: PageClientJsReport): string[] {
  const runtimeTag = page.usesReactivityRuntime
    ? ', shared reactivity runtime'
    : ', zero shared runtime'
  const lines = [
    `  - ${page.htmlFileName} (route "${page.routePath}", ${formatBytes(page.totalJsBytes)} JS${runtimeTag}):`,
  ]
  for (const attr of page.attributions) {
    const chain = attr.componentChain.join(' -> ')
    const reasonText = attr.reasons.join(', ')
    const kernelSuffix = attr.pullsReactivityRuntime ? ' [pulls shared reactivity runtime]' : ''
    lines.push(`      * ${chain} [${attr.chunkFileName}]: ${reasonText}${kernelSuffix}`)
  }
  return lines
}

export function formatClientJsReportMessage(analysis: SiteClientJsAnalysis): string {
  const lines = [
    `[vite-plugin-vue-static] Page client-JS attribution: ${analysis.staticPageCount} static (0 B JS), ${analysis.clientJsPageCount} interactive (${analysis.reactivityPageCount} with shared reactivity runtime)`,
  ]
  for (const page of analysis.pages) {
    if (!page.hasClientJs) {
      lines.push(`  - ${page.htmlFileName} (route "${page.routePath}"): 0 B JS`)
    } else {
      lines.push(...formatPageAttributionLines(page))
    }
  }
  return lines.join('\n')
}

export function formatStrictStaticViolationMessage(
  violations: readonly PageClientJsReport[],
  strictStatic: true | readonly string[],
): string {
  const scopeLabel =
    strictStatic === true
      ? '`strictStatic: true`'
      : `\`strictStatic: ${JSON.stringify(strictStatic)}\``
  const noun = violations.length === 1 ? 'page' : 'pages'
  const lines = [
    `[vite-plugin-vue-static] [STRICT_STATIC_VIOLATION] Client-side JavaScript was emitted on ${violations.length} ${noun} matched by ${scopeLabel}:`,
  ]
  for (const page of violations) {
    lines.push(...formatPageAttributionLines(page))
  }
  return lines.join('\n')
}

function toRelDisplayPath(root: string, absFile: string): string {
  const rel = path.relative(root, absFile)
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return normalizeFsPath(rel)
  return normalizeFsPath(absFile)
}

function ownerChainsToRelated(
  chains: readonly (readonly OwnerStackFrame[])[],
  root: string,
): DiagnosticLocation[] {
  const out: DiagnosticLocation[] = []
  const seen = new Set<string>()
  for (const chain of chains) {
    for (let i = chain.length - 1; i >= 0; i--) {
      const frame = chain[i]!
      const file = toRelDisplayPath(root, frame.file)
      const message = frame.routePath
        ? `${frame.componentName} [route "${frame.routePath}"]`
        : frame.componentName
      const key = `${file}:${frame.line ?? ''}:${frame.column ?? ''}:${message}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        file,
        ...(frame.line !== undefined ? { line: frame.line } : {}),
        ...(frame.column !== undefined ? { column: frame.column } : {}),
        message,
      })
    }
  }
  return out
}

export function createCheckStrictStaticDiagnostic(params: {
  htmlFileName: string
  routePath: string
  entryFile: string
  scripts: readonly CompiledAsset[]
  root: string
}): CompileDiagnostic {
  const allChains = params.scripts.flatMap((s) => s.ownerChains ?? [])
  const leafChains = filterLeafOwnerChains(allChains)
  const chainLabels = leafChains.map((chain) =>
    chain.map((f) => toRelDisplayPath(params.root, f.file)).join(' -> '),
  )
  const chainSuffix = chainLabels.length > 0 ? ` (via ${chainLabels.join('; ')})` : ''
  const related = ownerChainsToRelated(leafChains, params.root)
  return {
    code: 'STRICT_STATIC_VIOLATION',
    file: params.entryFile,
    message: `Client-side JavaScript was emitted on "${params.htmlFileName}" (route "${params.routePath}") matched by \`strictStatic\`${chainSuffix}.`,
    ...(related.length > 0 ? { related } : {}),
  }
}

export function reportAndEnforceClientJs(params: {
  compiledList: readonly CachedPageCompilation[]
  sharedBatchScripts: ReadonlyMap<string, string>
  emittedScriptMap: ReadonlyMap<string, string>
  emittedVendorFiles: ReadonlySet<string>
  actualScriptByLogical: ReadonlyMap<string, string>
  chunkImportsByFile: ReadonlyMap<string, readonly string[]>
  localModuleByFile: ReadonlyMap<string, string>
  renderedHtmlPages: ReadonlyArray<{ htmlFileName: string; finalHtml: string }>
  resolvedConfig: ResolvedConfig
  strictStatic?: VueStaticPluginOptions['strictStatic']
  reportStatic?: boolean
  pluginOptions?: VueStaticPluginOptions
}): SiteClientJsAnalysis | null {
  const { strictStatic, reportStatic, resolvedConfig, pluginOptions } = params
  const effectiveOptions: VueStaticPluginOptions = pluginOptions ?? { strictStatic, reportStatic }
  const configuredRule = effectiveOptions.diagnostics?.rules?.STRICT_STATIC_VIOLATION
  const effectiveStrictStatic =
    strictStatic ?? (configuredRule === 'error' || configuredRule === 'warn' ? true : undefined)
  const severity = resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'warn', {
    ...effectiveOptions,
    strictStatic: effectiveStrictStatic,
  })
  if (!effectiveStrictStatic && !reportStatic) return null

  const analysis = analyzeSiteClientJs({
    compiledList: params.compiledList,
    sharedBatchScripts: params.sharedBatchScripts,
    emittedScriptMap: params.emittedScriptMap,
    emittedVendorFiles: params.emittedVendorFiles,
    actualScriptByLogical: params.actualScriptByLogical,
    chunkImportsByFile: params.chunkImportsByFile,
    localModuleByFile: params.localModuleByFile,
    root: resolvedConfig.root,
    renderedHtmlPages: params.renderedHtmlPages,
    assetsDir: resolvedConfig.build?.assetsDir,
  })

  if (reportStatic) {
    resolvedConfig.logger.info(formatClientJsReportMessage(analysis))
  }

  const violations = findStrictStaticViolations(analysis, effectiveStrictStatic)
  if (violations.length > 0 && effectiveStrictStatic && severity !== 'off') {
    const message = formatStrictStaticViolationMessage(violations, effectiveStrictStatic)
    const first = violations[0]!
    const violationChains = violations.flatMap((page) =>
      page.attributions.flatMap((attr) => (attr.ownerFrames?.length ? [attr.ownerFrames] : [])),
    )
    const related = ownerChainsToRelated(violationChains, resolvedConfig.root)
    const diag = enrichCompileDiagnostic({
      code: 'STRICT_STATIC_VIOLATION',
      severity,
      file: first.htmlFileName,
      message,
      ...(related.length > 0 ? { related } : {}),
    })
    effectiveOptions.onDiagnostic?.(diag)
    if (severity === 'error') {
      throw new VueStaticCompileError(diag)
    }
    resolvedConfig.logger.warn(message)
  }

  return analysis
}
