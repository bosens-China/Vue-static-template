import {
  formatCode,
  minifyHtml,
  type FormatOption,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import {
  collectShellStylesheetHrefs,
  createFallbackHtmlShell,
  injectIntoHtmlShell,
} from '../html.js'
import { buildPageStoreHeadScripts, type ScannedStoreModule } from '../hydrator/script.js'
import { resolveAssetHref } from '../pages.js'
import type { ModuleLoader } from '../resolver.js'
import type {
  AssetHashStrategy,
  PageRoute,
  StaticFilesMap,
  VueStaticPluginOptions,
} from '../types.js'
import { createLayoutAssetPaths, DEFAULT_LAYOUT_PATHS } from './build/layout-paths.js'
import { getPageEntryScripts, type PreparedBuildState } from './build/prepare-state.js'
import { emitBundledSiteCss } from './css/bundle.js'
import {
  buildLocalModuleSourceMap,
  collectTransitiveJsPreloads,
  minifyVendorChunk,
  registerChunkLogicalMappings,
  stripRolldownVirtualComments,
} from './post-process.js'
import type { EmittedStaticAsset } from './helpers/static-assets.js'
import { assertNoRouteStaticCollisions, loadStaticFileEntries } from './static-files.js'
import { formatTimings, type TimingRecorder } from './timings/index.js'
import { reportBuildInlineDataWarnings } from './report/inline-data.js'
import { reportLargePageScripts } from './report/audit/large-page-script.js'
import { reportBuildImageAudits } from './report/media/image-dimension-diagnostics.js'
import { reportAndEnforceClientJs } from './report/strict-static.js'

export {
  getPageEntryScripts,
  prepareBuildState,
  type PreparedBuildState,
} from './build/prepare-state.js'

export const UNO_CSS_FILE = DEFAULT_LAYOUT_PATHS.unoCssFile
export const TRANSITIONS_CSS_FILE = DEFAULT_LAYOUT_PATHS.transitionsCssFile
export const VENDOR_JS_DIR = DEFAULT_LAYOUT_PATHS.vendorJsDir

export interface BundleEmitter {
  emitFile(asset: { type: 'asset'; fileName: string; source: string | Uint8Array }): void
}

export interface OutputBundleItem {
  type: 'asset' | 'chunk'
  fileName?: string
  source?: string | Uint8Array
  code?: string
  facadeModuleId?: string | null
  moduleIds?: string[]
  imports?: string[]
  viteMetadata?: {
    importedCss?: Set<string>
    importedAssets?: Set<string>
  }
}

export interface EmitSiteBundleParams {
  emitter: BundleEmitter
  bundle: Record<string, OutputBundleItem>
  resolvedConfig: ResolvedConfig
  pagesDirOption: string
  explicitBase: string | null
  formatOption: FormatOption
  hashStrategy: AssetHashStrategy
  navigation: boolean | undefined
  virtualPrefix: string
  files?: StaticFilesMap | (() => Promise<StaticFilesMap> | StaticFilesMap)
  strictStatic?: boolean | readonly string[]
  reportStatic?: boolean
  pluginOptions?: VueStaticPluginOptions
  buildState: PreparedBuildState
  emittedStaticAssets?: ReadonlyMap<string, EmittedStaticAsset>
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  resolveImport?: StaticDataResolver['resolveImport']
  loadModule?: ModuleLoader
  closeModuleRunner?: () => Promise<void>
  timings?: TimingRecorder
}

export function shouldEnableTransitions(
  routes: PageRoute[],
  navigation: boolean | undefined,
): boolean {
  if (navigation !== undefined) return navigation
  return routes.length > 1
}

export async function emitSiteBundle(params: EmitSiteBundleParams): Promise<void> {
  const { emitter, bundle, resolvedConfig, pagesDirOption, explicitBase, formatOption } = params
  const { hashStrategy, navigation, virtualPrefix, files, buildState } = params
  const timings = params.timings
  const startPhase = (phase: string) => timings?.start(phase) ?? (() => {})

  try {
    const htmlAsset = bundle['index.html']
    const sourceHtml =
      htmlAsset?.type === 'asset' && typeof htmlAsset.source === 'string'
        ? htmlAsset.source
        : createFallbackHtmlShell()

    const { routes, compiledList, sharedBatchScripts } = buildState
    const enableTransitions = shouldEnableTransitions(routes, navigation)
    const layoutPaths = createLayoutAssetPaths(resolvedConfig.build?.assetsDir)

    const actualScriptByLogical = new Map<string, string>()
    const emittedScriptMap = new Map<string, string>()
    const chunkImportsByFile = new Map<string, readonly string[]>()
    const chunkImportedCssByFile = new Map<string, readonly string[]>()
    const emittedVendorFiles = new Set<string>()
    const businessScriptsForUno: Array<{ fileName: string; code: string }> = []

    const localBySource = buildLocalModuleSourceMap(buildState.localModuleByFile)
    const stopScripts = startPhase('postProcessScripts')
    const chunkTasks: Array<Promise<void>> = []
    for (const [key, item] of Object.entries(bundle)) {
      if (key === 'index.html' || item.type !== 'chunk') continue
      const facade = item.facadeModuleId ?? ''
      const isBusinessChunk = facade.startsWith(virtualPrefix) || layoutPaths.isBusinessJsChunk(key)
      if (
        facade === `${virtualPrefix}__empty__.js` ||
        (!isBusinessChunk && (facade.endsWith('index.html') || !(item.code ?? '').trim()))
      ) {
        delete bundle[key]
        delete bundle[`${key}.map`]
        continue
      }

      chunkImportsByFile.set(key, item.imports ?? [])
      const importedCss = item.viteMetadata?.importedCss
      if (importedCss?.size) chunkImportedCssByFile.set(key, Array.from(importedCss))

      if (isBusinessChunk) {
        registerChunkLogicalMappings({
          chunkFileName: key,
          facadeModuleId: facade,
          moduleIds: item.moduleIds,
          virtualPrefix,
          localBySource,
          actualScriptByLogical,
        })
        chunkTasks.push(
          (async () => {
            const cleaned = stripRolldownVirtualComments(item.code ?? '')
            const formatted =
              resolvedConfig.build.minify !== false
                ? cleaned
                : await formatCode(cleaned, 'js', formatOption)
            item.code = formatted
            emittedScriptMap.set(key, formatted)
            businessScriptsForUno.push({ fileName: key, code: formatted })
          })(),
        )
        continue
      }

      emittedVendorFiles.add(key)
      chunkTasks.push(
        (async () => {
          let code = item.code ?? ''
          if (resolvedConfig.build.minify === false && key.startsWith(layoutPaths.vendorJsPrefix)) {
            code = await minifyVendorChunk(key, code)
            item.code = code
          }
          emittedScriptMap.set(key, code)
        })(),
      )
    }
    await Promise.all(chunkTasks)
    stopScripts({ count: chunkTasks.length })

    const stopCss = startPhase('bundleCss')
    const pageCssFiles = await emitBundledSiteCss({
      emitter,
      bundle,
      resolvedConfig,
      compiledList,
      businessScriptsForUno,
      enableTransitions,
      unoFileName: layoutPaths.unoCssFile,
      transitionsFileName: layoutPaths.transitionsCssFile,
      formatOption,
      hashStrategy,
      resolveAssetUrl: params.resolveAssetUrl,
      resolveImport: params.resolveImport,
    })
    stopCss({ count: pageCssFiles.size })

    const stopEmit = startPhase('emitHtmlAndAssets')
    const basePrefix = explicitBase ? explicitBase.replace(/^\/+/, '') : ''
    const normalizeShellAsset = (href: string): string => {
      const stripped = href.replace(/^\.?\//, '')
      return basePrefix && stripped.startsWith(basePrefix)
        ? stripped.slice(basePrefix.length)
        : stripped
    }
    const shellStylesheetFiles = new Set<string>(
      collectShellStylesheetHrefs(sourceHtml).map(normalizeShellAsset),
    )

    let emittedRootIndex = false
    const storeScanCache = new Map<string, ScannedStoreModule>()
    const renderedHtmlPages = await Promise.all(
      compiledList.map(async ({ route, result }) => {
        const sharedLogical = sharedBatchScripts.get(route.htmlFileName)
        const logicalEntries = sharedLogical
          ? [sharedLogical]
          : getPageEntryScripts(result.scripts, route.pagePrefix)
        const entryScripts = logicalEntries.map((f) => actualScriptByLogical.get(f) ?? f)
        const preloadFiles = collectTransitiveJsPreloads(
          entryScripts,
          emittedScriptMap,
          emittedVendorFiles,
          chunkImportsByFile,
        )
        const pageStyleFiles = [...(pageCssFiles.get(route.htmlFileName) ?? [])]
        if (chunkImportedCssByFile.size > 0) {
          const seenStyleFiles = new Set<string>([...shellStylesheetFiles, ...pageStyleFiles])
          for (const chunkFile of [...entryScripts, ...preloadFiles]) {
            for (const cssFile of chunkImportedCssByFile.get(chunkFile) ?? []) {
              if (bundle[cssFile]?.type === 'asset' && !seenStyleFiles.has(cssFile)) {
                seenStyleFiles.add(cssFile)
                pageStyleFiles.push(cssFile)
              }
            }
          }
        }
        const styleHrefs = pageStyleFiles.map((cssFile) =>
          resolveAssetHref(cssFile, route.htmlFileName, explicitBase),
        )
        const modulePreloadHrefs = preloadFiles.map((fileName) =>
          resolveAssetHref(fileName, route.htmlFileName, explicitBase),
        )
        const scriptSrcs = entryScripts.map((fileName) =>
          resolveAssetHref(fileName, route.htmlFileName, explicitBase),
        )
        const { headScripts } = buildPageStoreHeadScripts({
          result,
          resolveImport: params.resolveImport,
          cache: storeScanCache,
        })

        const shouldMinifyHtml = params.pluginOptions?.minifyHtml !== false
        const injected = injectIntoHtmlShell(sourceHtml, {
          bodyHtml: result.html,
          styleHrefs,
          modulePreloadHrefs,
          scriptSrcs,
          headScripts,
          speculationRules: enableTransitions,
          compact: shouldMinifyHtml,
          meta: result.meta,
          resolveHeadHref: (assetPath) =>
            resolveAssetHref(normalizeShellAsset(assetPath), route.htmlFileName, explicitBase),
        })
        const finalHtml = shouldMinifyHtml
          ? minifyHtml(injected)
          : await formatCode(injected, 'html', formatOption)
        return { htmlFileName: route.htmlFileName, finalHtml }
      }),
    )

    for (const { htmlFileName, finalHtml } of renderedHtmlPages) {
      if (htmlFileName === 'index.html' && htmlAsset && htmlAsset.type === 'asset') {
        htmlAsset.source = finalHtml
        emittedRootIndex = true
      } else {
        emitter.emitFile({ type: 'asset', fileName: htmlFileName, source: finalHtml })
      }
    }

    const extraStaticFiles = await loadStaticFileEntries({
      root: resolvedConfig.root,
      pagesDirOption,
      aliases: resolvedConfig.resolve.alias,
      files,
      loadModule: params.loadModule,
    })
    assertNoRouteStaticCollisions(routes, extraStaticFiles)
    for (const entry of extraStaticFiles.values()) {
      emitter.emitFile({ type: 'asset', fileName: entry.fileName, source: entry.content })
    }
    for (const asset of params.emittedStaticAssets?.values() ?? []) {
      emitter.emitFile({ type: 'asset', fileName: asset.fileName, source: asset.source })
    }

    if (!emittedRootIndex && htmlAsset) {
      delete bundle['index.html']
    }
    stopEmit({ count: renderedHtmlPages.length + extraStaticFiles.size })

    const stopReports = startPhase('reportsAndAudits')

    const commonReport = {
      emittedScriptMap,
      actualScriptByLogical,
      compiledList,
      resolvedConfig,
      chunkImportsByFile,
      localModuleByFile: buildState.localModuleByFile,
      pluginOptions: params.pluginOptions,
    }
    reportBuildInlineDataWarnings(commonReport)
    reportLargePageScripts({ ...commonReport, sharedBatchScripts })
    reportBuildImageAudits({
      renderedHtmlPages,
      compiledList,
      bundle,
      extraAssets: params.emittedStaticAssets?.values() ?? [],
      explicitBase,
      resolvedConfig,
      pluginOptions: params.pluginOptions,
    })
    reportAndEnforceClientJs({
      ...commonReport,
      sharedBatchScripts,
      emittedVendorFiles,
      renderedHtmlPages,
      strictStatic: params.strictStatic,
      reportStatic: params.reportStatic,
    })
    stopReports({ count: compiledList.length })
    const summary = timings?.summary()
    if (summary) resolvedConfig.logger.info(`\n${formatTimings(summary, 'build timings')}\n`)
  } finally {
    await params.closeModuleRunner?.()
  }
}
