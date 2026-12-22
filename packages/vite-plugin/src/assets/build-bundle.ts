import {
  DOM_RUNTIME_PACKAGE,
  extractSharedDomHelperImports,
  formatCode,
  type CompiledAsset,
  type ComponentIdentityRegistry,
  type FormatOption,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import {
  collectShellStylesheetHrefs,
  createFallbackHtmlShell,
  injectIntoHtmlShell,
} from '../html.js'
import { resolveAssetHref, scanPages } from '../pages.js'
import type { ModuleLoader } from '../resolver.js'
import type {
  AssetHashStrategy,
  CachedPageCompilation,
  ContentExtension,
  PageRoute,
  StaticFilesMap,
  VueStaticPluginOptions,
} from '../types.js'
import { emitBundledSiteCss } from './css/bundle.js'
import {
  collectDeduplicatedLocalModules,
  collectTransitiveJsPreloads,
  deduplicateBatchEntryScripts,
  minifyVendorChunk,
  registerChunkLogicalMappings,
  stripRolldownVirtualComments,
} from './post-process.js'
import { recompileCollidingRoutes } from './helpers/component-styles.js'
import { deduplicateComponentScriptVariants } from './helpers/component-variants.js'
import type { EmittedStaticAsset } from './helpers/static-assets.js'
import { assertNoRouteStaticCollisions, loadStaticFileEntries } from './static-files.js'
import { reportBuildInlineDataWarnings } from './report/inline-data.js'
import { reportLargePageScripts } from './report/audit/large-page-script.js'
import { reportLargeImageAssets } from './report/media/large-image.js'
import { reportAndEnforceClientJs } from './report/strict-static.js'
import { rewriteVendorImportsToBare } from './vendor.js'

export const UNO_CSS_FILE = 'assets/css/uno.css'
export const TRANSITIONS_CSS_FILE = 'assets/css/transitions.css'
export const VENDOR_JS_DIR = 'assets/js/vendor'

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

export interface PreparedBuildState {
  routes: PageRoute[]
  compiledList: CachedPageCompilation[]
  sharedBatchScripts: Map<string, string>
  entryScripts: Set<string>
  virtualScripts: Map<string, string>
  allNpmImports: string[]
  localModuleByFile: Map<string, string>
  localModuleNameByPath: Map<string, string>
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
}

export function getPageEntryScripts(scripts: CompiledAsset[], pagePrefix: string): string[] {
  const nonEmpty = scripts.filter((s) => s.code.trim().length > 0)
  if (nonEmpty.length === 0) return []
  const pageEntry = `assets/js/pages/${pagePrefix}.js`
  if (nonEmpty.some((s) => s.fileName === pageEntry)) return [pageEntry]
  return nonEmpty.map((s) => s.fileName)
}

export function shouldEnableTransitions(
  routes: PageRoute[],
  navigation: boolean | undefined,
): boolean {
  if (navigation !== undefined) return navigation
  return routes.length > 1
}

export async function prepareBuildState(params: {
  root: string
  pagesDirOption: string
  cleanUrls: boolean
  aliases: ResolvedConfig['resolve']['alias']
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
  loadModule?: ModuleLoader
  knownVendorByPath?: Map<string, string>
  extensions?: readonly ContentExtension[]
}): Promise<PreparedBuildState> {
  const routes = await scanPages(
    params.root,
    params.pagesDirOption,
    params.cleanUrls,
    params.aliases,
    params.loadModule,
    params.extensions,
  )
  const compiledList: CachedPageCompilation[] = []
  for (const route of routes) {
    compiledList.push(await params.compileRoute(route))
  }

  if (params.identityRegistry) {
    const changedFiles = params.identityRegistry.canonicalizeCollisions()
    if (changedFiles.size > 0) {
      await recompileCollidingRoutes(compiledList, changedFiles, params.compileRoute)
    }
  }

  deduplicateComponentScriptVariants(compiledList)
  const sharedBatchScripts = deduplicateBatchEntryScripts(compiledList)
  const { rawScripts, localModuleByFile, localModuleNameByPath } = collectDeduplicatedLocalModules(
    compiledList,
    {
      rootDir: params.root,
      aliases: params.aliases,
      knownVendorByPath: params.knownVendorByPath,
    },
  )
  const entryScripts = new Set<string>()
  const npmImportSet = new Set<string>()
  if (extractSharedDomHelperImports(rawScripts)) npmImportSet.add(DOM_RUNTIME_PACKAGE)

  for (const compiled of compiledList) {
    const sharedEntry = sharedBatchScripts.get(compiled.route.htmlFileName)
    const pageEntries = sharedEntry
      ? [sharedEntry]
      : getPageEntryScripts(compiled.result.scripts, compiled.route.pagePrefix)
    for (const entry of pageEntries) entryScripts.add(entry)
    for (const pkg of compiled.result.npmImports) npmImportSet.add(pkg)
  }

  const allNpmImports = Array.from(npmImportSet)
  const virtualScripts = new Map<string, string>()
  for (const [fileName, code] of rawScripts.entries()) {
    virtualScripts.set(fileName, rewriteVendorImportsToBare(code, allNpmImports))
  }

  return {
    routes,
    compiledList,
    sharedBatchScripts,
    entryScripts,
    virtualScripts,
    allNpmImports,
    localModuleByFile,
    localModuleNameByPath,
  }
}

export async function emitSiteBundle(params: EmitSiteBundleParams): Promise<void> {
  const { emitter, bundle, resolvedConfig, pagesDirOption, explicitBase, formatOption } = params
  const { hashStrategy, navigation, virtualPrefix, files, buildState } = params

  try {
    const htmlAsset = bundle['index.html']
    const sourceHtml =
      htmlAsset?.type === 'asset' && typeof htmlAsset.source === 'string'
        ? htmlAsset.source
        : createFallbackHtmlShell()

    const { routes, compiledList, sharedBatchScripts } = buildState
    const enableTransitions = shouldEnableTransitions(routes, navigation)

    const actualScriptByLogical = new Map<string, string>()
    const emittedScriptMap = new Map<string, string>()
    const chunkImportsByFile = new Map<string, readonly string[]>()
    const chunkImportedCssByFile = new Map<string, readonly string[]>()
    const emittedVendorFiles = new Set<string>()
    const businessScriptsForUno: Array<{ fileName: string; code: string }> = []

    const chunkTasks: Array<Promise<void>> = []
    for (const [key, item] of Object.entries(bundle)) {
      if (key === 'index.html' || item.type !== 'chunk') continue
      const facade = item.facadeModuleId ?? ''
      const isBusinessChunk =
        facade.startsWith(virtualPrefix) ||
        /^assets\/js\/(?:pages|components|composables|utils)\//.test(key)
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
          localModuleByFile: buildState.localModuleByFile,
          actualScriptByLogical,
        })
        chunkTasks.push(
          (async () => {
            const cleaned = stripRolldownVirtualComments(item.code ?? '')
            const formatted = await formatCode(cleaned, 'js', formatOption)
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
          if (resolvedConfig.build.minify === false && key.startsWith(`${VENDOR_JS_DIR}/`)) {
            code = await minifyVendorChunk(key, code)
            item.code = code
          }
          emittedScriptMap.set(key, code)
        })(),
      )
    }
    await Promise.all(chunkTasks)

    const pageCssFiles = await emitBundledSiteCss({
      emitter,
      bundle,
      resolvedConfig,
      compiledList,
      businessScriptsForUno,
      enableTransitions,
      unoFileName: UNO_CSS_FILE,
      transitionsFileName: TRANSITIONS_CSS_FILE,
      formatOption,
      hashStrategy,
      resolveAssetUrl: params.resolveAssetUrl,
      resolveImport: params.resolveImport,
    })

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

        const injected = injectIntoHtmlShell(sourceHtml, {
          bodyHtml: result.html,
          styleHrefs,
          modulePreloadHrefs,
          scriptSrcs,
          speculationRules: enableTransitions,
          meta: result.meta,
          resolveHeadHref: (assetPath) =>
            resolveAssetHref(normalizeShellAsset(assetPath), route.htmlFileName, explicitBase),
        })
        const finalHtml = await formatCode(injected, 'html', formatOption)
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
    reportLargeImageAssets({
      bundle,
      extraAssets: params.emittedStaticAssets?.values() ?? [],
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
  } finally {
    await params.closeModuleRunner?.()
  }
}
