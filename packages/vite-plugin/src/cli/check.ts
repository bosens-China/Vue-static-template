import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { resolveConfig } from 'vite'
import {
  resolveLargeImageThreshold,
  scanProjectLargeImages,
} from '../assets/report/media/large-image.js'
import { createTimingRecorder } from '../assets/timings/index.js'
import {
  createMissingPluginDiagnostic,
  extractVueStaticPluginApi,
  resolveDiagnosticSeverity,
  validateDiagnosticRules,
} from '../diagnostics/index.js'
import { notifyExtensionsConfigured } from '../extensions/index.js'
import { normalizeExplicitBase } from '../pages.js'
import { createStaticDataResolver } from '../resolver.js'
import { resolveI18nOptions, toExtensionI18nConfig } from '../routing/i18n.js'
import { syncProjectRoutesDts } from '../routing/routes-dts.js'
import type { CheckSiteOptions, CheckSiteResult, VueStaticPluginOptions } from '../types.js'
import { runFullSiteCheck } from './full-check.js'
import { collectProjectFiles, scanProjectSourceFiles, scanStaticPageStructure } from './scan.js'

export type { CheckSiteOptions, CheckSiteResult }

const STRUCTURE_ERROR_CODES = new Set([
  'MISSING_PAGES_DIR',
  'INVALID_ROUTE_SEGMENT',
  'MISSING_PATHS_FILE',
  'ROUTE_CONFLICT',
])

export async function checkSite(options: CheckSiteOptions = {}): Promise<CheckSiteResult> {
  const startedAt = Date.now()
  const timings = createTimingRecorder(options.timings === true)
  const mode: 'fast' | 'full' = options.full ? 'full' : 'fast'
  const root = path.resolve(options.root ?? process.cwd())
  const resolvedConfig = await resolveConfig(
    { root, configFile: options.configFile, logLevel: 'silent' },
    'build',
  )
  const pluginApi = extractVueStaticPluginApi(resolvedConfig)
  if (!pluginApi.found && options.pluginOptions === undefined && options.configFile !== false) {
    return {
      ok: false,
      mode,
      filesChecked: 0,
      routesChecked: 0,
      errorCount: 1,
      warningCount: 0,
      durationMs: Date.now() - startedAt,
      diagnostics: [createMissingPluginDiagnostic(resolvedConfig)],
    }
  }
  const pluginOptions: VueStaticPluginOptions = {
    ...pluginApi.options,
    ...options.pluginOptions,
  }
  const pagesDirOption = pluginOptions.pagesDir ?? 'src/pages'
  const cleanUrls = pluginOptions.cleanUrls ?? false
  const resolvedI18n = resolveI18nOptions(pluginOptions.i18n)
  const explicitBase = pluginApi.hasExplicitBaseGetter
    ? pluginApi.explicitBase
    : resolvedConfig.base === '/'
      ? null
      : normalizeExplicitBase(resolvedConfig.base)
  const outDirAbs = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir ?? 'dist')
  const { indexRoutes } = syncProjectRoutesDts({
    root: resolvedConfig.root,
    pagesDirOption,
    extensions: pluginOptions.extensions,
    locales: resolvedI18n?.locales,
    write: pluginOptions.writeRoutesDts,
  })
  const extCtx = {
    root: resolvedConfig.root,
    pagesDir: pagesDirOption,
    cleanUrls,
    explicitBase,
    ...(resolvedI18n ? { i18n: toExtensionI18nConfig(resolvedI18n) } : {}),
  }
  notifyExtensionsConfigured(pluginOptions.extensions, extCtx)

  const rawDiagnostics: Array<{
    diag: CompileDiagnostic
    source?: string
    defaultSeverity: 'error' | 'warn'
  }> = []
  const pushDiag = (
    diag: CompileDiagnostic,
    defaultSeverity: 'error' | 'warn',
    source?: string,
  ): void => {
    rawDiagnostics.push({ diag, source, defaultSeverity })
  }
  const pushCaught = (err: unknown, fallbackFile: string, fallbackCode: string): void => {
    if (err instanceof VueStaticCompileError) {
      pushDiag(err.diagnostic, 'error')
      return
    }
    const message = err instanceof Error ? err.message : String(err)
    pushDiag({ code: fallbackCode, file: fallbackFile, message }, 'error')
  }

  const ruleConfigFile =
    resolvedConfig.configFile ?? path.join(resolvedConfig.root, 'vite.config.ts')
  for (const diag of validateDiagnosticRules(pluginOptions, ruleConfigFile)) {
    pushDiag(diag, 'warn')
  }

  const { vueFiles, scriptFiles } = collectProjectFiles(resolvedConfig.root, outDirAbs)
  const stopSources = timings.start('scanSources')
  scanProjectSourceFiles(vueFiles, scriptFiles, pushDiag)
  stopSources({ count: vueFiles.length + scriptFiles.length })

  const readOnlyResolver =
    mode === 'fast'
      ? createStaticDataResolver({
          root: resolvedConfig.root,
          aliases: resolvedConfig.resolve.alias,
        })
      : undefined
  const stopStructure = timings.start(mode === 'fast' ? 'scanPages' : 'scanStructure')
  let routesChecked = scanStaticPageStructure({
    root: resolvedConfig.root,
    pagesDirOption,
    cleanUrls,
    checkStaticRequiredProps: mode === 'fast',
    extensions: pluginOptions.extensions,
    i18n: pluginOptions.i18n,
    resolver: readOnlyResolver,
    onDiag: pushDiag,
  })
  stopStructure({ count: routesChecked })
  const hasStructureError = rawDiagnostics.some(
    (d) => d.defaultSeverity === 'error' && STRUCTURE_ERROR_CODES.has(d.diag.code),
  )

  const referencedSrcImages = new Set<string>()
  if (mode === 'full' && !hasStructureError) {
    const scannedCount = await runFullSiteCheck({
      resolvedConfig,
      pluginOptions,
      pagesDirOption,
      cleanUrls,
      explicitBase,
      indexRoutes,
      resolvedI18n,
      extCtx,
      timings,
      referencedSrcImages,
      pushDiag,
      pushCaught,
    })
    if (scannedCount !== null) routesChecked = scannedCount
  }

  if (mode === 'full') {
    const stopImages = timings.start('auditImages')
    const imageDiags = scanProjectLargeImages({
      root: resolvedConfig.root,
      publicDir: resolvedConfig.publicDir,
      thresholdBytes: resolveLargeImageThreshold(pluginOptions),
      referencedSrcImages,
    })
    for (const diag of imageDiags) pushDiag(diag, 'warn')
    stopImages({ count: imageDiags.length })
  }

  const seen = new Set<string>()
  const diagnostics: CompileDiagnostic[] = []
  let errorCount = 0
  let warningCount = 0

  for (const item of rawDiagnostics) {
    const severity = resolveDiagnosticSeverity(item.diag.code, item.defaultSeverity, pluginOptions)
    if (severity === 'off') continue
    const enriched = enrichCompileDiagnostic({ ...item.diag, severity }, item.source)
    const key = `${enriched.code}:${enriched.file}:${enriched.line ?? ''}:${enriched.column ?? ''}:${enriched.message}`
    if (seen.has(key)) continue
    seen.add(key)
    diagnostics.push(enriched)
    pluginOptions.onDiagnostic?.(enriched)
    if (severity === 'error') errorCount++
    else warningCount++
  }

  return {
    ok: errorCount === 0,
    mode,
    filesChecked: vueFiles.length + scriptFiles.length,
    routesChecked,
    errorCount,
    warningCount,
    durationMs: Date.now() - startedAt,
    diagnostics,
    ...(timings.enabled ? { timings: timings.summary() } : {}),
  }
}
