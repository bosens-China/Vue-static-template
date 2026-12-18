import { formatCode, type CompiledAsset, type FormatOption } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { createFallbackHtmlShell, injectIntoHtmlShell, TRANSITIONS_CSS } from '../html.js'
import { resolveAssetHref, scanPages } from '../pages.js'
import type {
  AssetHashStrategy,
  CachedPageCompilation,
  PageRoute,
  StaticFilesMap,
} from '../types.js'
import {
  applyContentHash,
  collectDeduplicatedLocalModules,
  collectTransitiveJsPreloads,
  deduplicateBatchEntryScripts,
  minifyVendorChunk,
  processCssWithPostcss,
  stripRolldownVirtualComments,
} from './post-process.js'
import { deduplicateComponentScriptVariants } from './helpers/component-variants.js'
import { loadStaticFileEntries } from './static-files.js'
import { findUnoContext, generateSiteUnoCss } from './unocss.js'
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
  buildState: PreparedBuildState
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
}): Promise<PreparedBuildState> {
  const routes = await scanPages(
    params.root,
    params.pagesDirOption,
    params.cleanUrls,
    params.aliases,
  )
  const compiledList: CachedPageCompilation[] = []
  for (const route of routes) {
    compiledList.push(await params.compileRoute(route))
  }

  deduplicateComponentScriptVariants(compiledList)
  const sharedBatchScripts = deduplicateBatchEntryScripts(compiledList)
  const { rawScripts, localModuleByFile, localModuleNameByPath } =
    collectDeduplicatedLocalModules(compiledList)
  const entryScripts = new Set<string>()
  const npmImportSet = new Set<string>()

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
  const {
    emitter,
    bundle,
    resolvedConfig,
    pagesDirOption,
    explicitBase,
    formatOption,
    hashStrategy,
    navigation,
    virtualPrefix,
    files,
    buildState,
  } = params

  const htmlAsset = bundle['index.html']
  const viteProcessedHtml =
    htmlAsset && htmlAsset.type === 'asset' && typeof htmlAsset.source === 'string'
      ? htmlAsset.source
      : null
  const sourceHtml = viteProcessedHtml ?? createFallbackHtmlShell()

  const { routes, compiledList, sharedBatchScripts } = buildState
  const enableTransitions = shouldEnableTransitions(routes, navigation)
  const hashExternal = hashStrategy !== 'none'
  const hashUser = hashStrategy === 'all'

  const actualScriptByLogical = new Map<string, string>()
  const emittedScriptMap = new Map<string, string>()
  const emittedVendorFiles = new Set<string>()
  const businessScriptsForUno: Array<{ fileName: string; code: string }> = []

  const chunkTasks: Array<Promise<void>> = []
  for (const [key, item] of Object.entries(bundle)) {
    if (key === 'index.html' || item.type !== 'chunk') continue
    const facade = item.facadeModuleId ?? ''
    const isBusinessChunk =
      facade.startsWith(virtualPrefix) ||
      key.startsWith('assets/js/pages/') ||
      key.startsWith('assets/js/components/') ||
      key.startsWith('assets/js/composables/') ||
      key.startsWith('assets/js/utils/')

    if (isBusinessChunk) {
      if (facade.startsWith(virtualPrefix)) {
        actualScriptByLogical.set(facade.slice(virtualPrefix.length), key)
      }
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

    const isHtmlProxy = facade.endsWith('index.html')
    if (isHtmlProxy || (item.code ?? '').trim().length === 0) {
      delete bundle[key]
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

  const allComponentStyles = new Map<string, { code: string; sourceFile?: string }>()
  const pageOwnStyles = new Map<string, { code: string; sourceFile?: string }>()
  for (const compiled of compiledList) {
    const pageCssFile = `assets/css/pages/${compiled.route.pagePrefix}.css`
    for (const style of compiled.result.styles) {
      if (style.code.trim().length === 0) continue
      const entry = { code: style.code, sourceFile: style.sourceFile }
      if (style.fileName === pageCssFile) {
        pageOwnStyles.set(compiled.route.htmlFileName, entry)
      } else {
        allComponentStyles.set(style.fileName, entry)
      }
    }
  }

  let emittedUnoFile: string | null = null
  const unoCtx = findUnoContext(resolvedConfig)
  if (unoCtx) {
    const rawUno = await generateSiteUnoCss(
      unoCtx,
      compiledList,
      resolvedConfig.root,
      businessScriptsForUno,
    )
    if (rawUno.trim().length > 0) {
      const processedUno = await processCssWithPostcss(
        rawUno,
        UNO_CSS_FILE,
        resolvedConfig,
        formatOption,
      )
      emittedUnoFile = hashExternal ? applyContentHash(UNO_CSS_FILE, processedUno) : UNO_CSS_FILE
      emitter.emitFile({ type: 'asset', fileName: emittedUnoFile, source: processedUno })
    }
  }

  let emittedTransitionsFile: string | null = null
  if (enableTransitions) {
    const processedTransitions = await processCssWithPostcss(
      TRANSITIONS_CSS,
      TRANSITIONS_CSS_FILE,
      resolvedConfig,
      formatOption,
    )
    emittedTransitionsFile = hashExternal
      ? applyContentHash(TRANSITIONS_CSS_FILE, processedTransitions)
      : TRANSITIONS_CSS_FILE
    emitter.emitFile({
      type: 'asset',
      fileName: emittedTransitionsFile,
      source: processedTransitions,
    })
  }

  const emittedComponentCss = new Map<string, string>()
  const processedCompStyles = await Promise.all(
    Array.from(allComponentStyles.entries(), async ([logicalName, { code, sourceFile }]) => {
      const source = await processCssWithPostcss(
        code,
        logicalName,
        resolvedConfig,
        formatOption,
        sourceFile,
      )
      const fileName = hashUser ? applyContentHash(logicalName, source) : logicalName
      return { logicalName, fileName, source }
    }),
  )
  for (const item of processedCompStyles) {
    emitter.emitFile({ type: 'asset', fileName: item.fileName, source: item.source })
    emittedComponentCss.set(item.logicalName, item.fileName)
  }

  const emittedPageCss = new Map<string, string>()
  const processedPageStyles = await Promise.all(
    Array.from(pageOwnStyles.entries(), async ([htmlFileName, { code, sourceFile }]) => {
      const match = compiledList.find((c) => c.route.htmlFileName === htmlFileName)!
      const logicalName = `assets/css/pages/${match.route.pagePrefix}.css`
      const source = await processCssWithPostcss(
        code,
        logicalName,
        resolvedConfig,
        formatOption,
        sourceFile,
      )
      const fileName = hashUser ? applyContentHash(logicalName, source) : logicalName
      return { htmlFileName, fileName, source }
    }),
  )
  for (const item of processedPageStyles) {
    emitter.emitFile({ type: 'asset', fileName: item.fileName, source: item.source })
    emittedPageCss.set(item.htmlFileName, item.fileName)
  }

  const basePrefix = explicitBase ? explicitBase.replace(/^\/+/, '') : ''
  const normalizeShellAsset = (href: string): string => {
    const stripped = href.replace(/^\.?\//, '')
    return basePrefix && stripped.startsWith(basePrefix)
      ? stripped.slice(basePrefix.length)
      : stripped
  }

  let emittedRootIndex = false
  const renderedHtmlPages = await Promise.all(
    compiledList.map(async ({ route, result }) => {
      const pageCssLogical = `assets/css/pages/${route.pagePrefix}.css`
      const styleHrefs: string[] = []
      if (emittedUnoFile) {
        styleHrefs.push(resolveAssetHref(emittedUnoFile, route.htmlFileName, explicitBase))
      }
      if (emittedTransitionsFile) {
        styleHrefs.push(resolveAssetHref(emittedTransitionsFile, route.htmlFileName, explicitBase))
      }
      for (const style of result.styles) {
        if (style.code.trim().length > 0 && style.fileName !== pageCssLogical) {
          const emitted = emittedComponentCss.get(style.fileName) ?? style.fileName
          styleHrefs.push(resolveAssetHref(emitted, route.htmlFileName, explicitBase))
        }
      }
      const emittedPageStyle = emittedPageCss.get(route.htmlFileName)
      if (emittedPageStyle) {
        styleHrefs.push(resolveAssetHref(emittedPageStyle, route.htmlFileName, explicitBase))
      }

      const sharedLogical = sharedBatchScripts.get(route.htmlFileName)
      const logicalEntries = sharedLogical
        ? [sharedLogical]
        : getPageEntryScripts(result.scripts, route.pagePrefix)
      const entryScripts = logicalEntries.map((f) => actualScriptByLogical.get(f) ?? f)
      const modulePreloadHrefs = collectTransitiveJsPreloads(
        entryScripts,
        emittedScriptMap,
        emittedVendorFiles,
      ).map((fileName) => resolveAssetHref(fileName, route.htmlFileName, explicitBase))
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
  })
  for (const entry of extraStaticFiles.values()) {
    emitter.emitFile({ type: 'asset', fileName: entry.fileName, source: entry.content })
  }

  if (!emittedRootIndex && htmlAsset) {
    delete bundle['index.html']
  }
}
