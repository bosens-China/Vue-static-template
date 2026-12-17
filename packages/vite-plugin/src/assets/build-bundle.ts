import { formatCode } from '@vue-static-template/core'
import type { CompiledAsset } from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { createFallbackHtmlShell, injectIntoHtmlShell, TRANSITIONS_CSS } from '../html.js'
import { resolveAssetHref, scanPages } from '../pages.js'
import type {
  CachedPageCompilation,
  PageRoute,
  StaticFileEntry,
  VueStaticPluginOptions,
} from '../types.js'
import {
  collectTransitiveJsPreloads,
  processCssWithPostcss,
  rebaseRelativeJsImports,
  transformJsToTarget,
} from './post-process.js'
import { loadStaticFileEntries } from './static-files.js'
import { findUnoContext, generateSplitUnoCss } from './unocss.js'
import { bundleVendorPackage, collectVendorBindings } from './vendor.js'

export const UNO_CSS_FILE = 'assets/css/uno.css'
export const TRANSITIONS_CSS_FILE = 'assets/css/transitions.css'
export const VENDOR_JS_DIR = 'assets/js/vendor'

export interface BundleEmitter {
  emitFile(asset: { type: 'asset'; fileName: string; source: string | Uint8Array }): void
}

export interface OutputBundleItem {
  type: 'asset' | 'chunk'
  source?: string | Uint8Array
  code?: string
  facadeModuleId?: string | null
}

export interface EmitSiteBundleParams {
  emitter: BundleEmitter
  bundle: Record<string, OutputBundleItem>
  resolvedConfig: ResolvedConfig
  rawBuildHtml: string | null
  pagesDirOption: string
  cleanUrls: boolean
  explicitBase: string | null
  shouldFormat: boolean
  target: string
  navigation: VueStaticPluginOptions['navigation']
  unoStrategy: 'split' | 'shared'
  staticFiles?: () => Promise<StaticFileEntry[]> | StaticFileEntry[]
  compileRoute: (route: PageRoute) => Promise<CachedPageCompilation>
}

export function getPageEntryScripts(scripts: CompiledAsset[], pagePrefix: string): string[] {
  const nonEmpty = scripts.filter((s) => s.code.trim().length > 0)
  if (nonEmpty.length === 0) {
    return []
  }
  const pageEntry = `assets/js/pages/${pagePrefix}.js`
  if (nonEmpty.some((s) => s.fileName === pageEntry)) {
    return [pageEntry]
  }
  return nonEmpty.map((s) => s.fileName)
}

export function shouldEnableTransitions(
  routes: PageRoute[],
  navigation: 'css' | false | undefined,
): boolean {
  return navigation !== false && routes.length > 1 && routes.some((r) => r.layouts.length > 0)
}

function deduplicateBatchEntryScripts(compiledList: CachedPageCompilation[]): Map<string, string> {
  // Maps htmlFileName -> shared script fileName when all pages in a batch template share identical entry JS
  const sharedScriptByPage = new Map<string, string>()
  const groups = new Map<string, CachedPageCompilation[]>()

  for (const item of compiledList) {
    if (!item.route.batchSlug) continue
    const key = `${item.route.entryFile}::${item.route.batchSlug}`
    const list = groups.get(key)
    if (list) list.push(item)
    else groups.set(key, [item])
  }

  for (const group of groups.values()) {
    if (group.length <= 1) continue
    const batchSlug = group[0]?.route.batchSlug
    if (!batchSlug) continue
    const sharedFileName = `assets/js/pages/${batchSlug}.js`

    const normalizedCodes: string[] = []
    let allHaveEntry = true

    for (const item of group) {
      const originalFileName = `assets/js/pages/${item.route.pagePrefix}.js`
      const entryScript = item.result.scripts.find(
        (s) => s.fileName === originalFileName && s.code.trim().length > 0,
      )
      if (!entryScript) {
        allHaveEntry = false
        break
      }
      normalizedCodes.push(
        rebaseRelativeJsImports(entryScript.code, originalFileName, sharedFileName),
      )
    }

    if (!allHaveEntry || normalizedCodes.length !== group.length) continue
    const firstCode = normalizedCodes[0]
    if (firstCode === undefined || !normalizedCodes.every((code) => code === firstCode)) {
      continue
    }

    for (const item of group) {
      const originalFileName = `assets/js/pages/${item.route.pagePrefix}.js`
      item.result.scripts = item.result.scripts.map((script) =>
        script.fileName === originalFileName
          ? { fileName: sharedFileName, code: firstCode }
          : script,
      )
      sharedScriptByPage.set(item.route.htmlFileName, sharedFileName)
    }
  }

  return sharedScriptByPage
}

export async function emitSiteBundle(params: EmitSiteBundleParams): Promise<void> {
  const {
    emitter,
    bundle,
    resolvedConfig,
    rawBuildHtml,
    pagesDirOption,
    cleanUrls,
    explicitBase,
    shouldFormat,
    target,
    navigation,
    unoStrategy,
    staticFiles,
    compileRoute,
  } = params

  const htmlAsset = bundle['index.html']
  const fallbackHtml =
    htmlAsset && htmlAsset.type === 'asset' && typeof htmlAsset.source === 'string'
      ? htmlAsset.source
      : createFallbackHtmlShell()
  const sourceHtml = rawBuildHtml ?? fallbackHtml

  const routes = await scanPages(
    resolvedConfig.root,
    pagesDirOption,
    cleanUrls,
    resolvedConfig.resolve.alias,
  )
  const enableTransitions = shouldEnableTransitions(routes, navigation)

  for (const [key, item] of Object.entries(bundle)) {
    if (key === 'index.html') continue
    if (item.type === 'chunk') {
      const isHtmlProxy =
        typeof item.facadeModuleId === 'string' && item.facadeModuleId.endsWith('index.html')
      if (isHtmlProxy || (item.code ?? '').trim().length === 0) {
        delete bundle[key]
      }
    }
  }

  const compiledList: CachedPageCompilation[] = []
  for (const route of routes) {
    compiledList.push(await compileRoute(route))
  }

  const sharedBatchScripts = deduplicateBatchEntryScripts(compiledList)

  const allComponentStyles = new Map<string, string>()
  const pageOwnStyles = new Map<string, string>()
  const allScripts = new Map<string, string>()
  const allNpmImports = new Set<string>()

  for (const compiled of compiledList) {
    const pageCssFile = `assets/css/pages/${compiled.route.pagePrefix}.css`
    for (const style of compiled.result.styles) {
      if (style.code.trim().length === 0) continue
      if (style.fileName === pageCssFile) {
        pageOwnStyles.set(compiled.route.htmlFileName, style.code)
      } else {
        allComponentStyles.set(style.fileName, style.code)
      }
    }
    for (const script of compiled.result.scripts) {
      if (script.code.trim().length > 0) allScripts.set(script.fileName, script.code)
    }
    for (const pkg of compiled.result.npmImports) allNpmImports.add(pkg)
  }

  let hasUnoCss = false
  let pageUnoCss = new Map<string, string>()
  const unoCtx = findUnoContext(resolvedConfig)
  if (unoCtx) {
    const splitUno = await generateSplitUnoCss(
      unoCtx,
      compiledList,
      allScripts,
      resolvedConfig.root,
      unoStrategy,
      shouldFormat,
    )
    pageUnoCss = splitUno.pageCss
    if (splitUno.sharedCss.trim().length > 0) {
      const processedUno = await processCssWithPostcss(
        splitUno.sharedCss,
        UNO_CSS_FILE,
        resolvedConfig,
        shouldFormat,
      )
      emitter.emitFile({ type: 'asset', fileName: UNO_CSS_FILE, source: processedUno })
      hasUnoCss = true
    }
  }

  if (enableTransitions) {
    const formattedTransitions = shouldFormat
      ? await formatCode(TRANSITIONS_CSS, 'css')
      : TRANSITIONS_CSS
    const processedTransitions = await processCssWithPostcss(
      formattedTransitions,
      TRANSITIONS_CSS_FILE,
      resolvedConfig,
      shouldFormat,
    )
    emitter.emitFile({
      type: 'asset',
      fileName: TRANSITIONS_CSS_FILE,
      source: processedTransitions,
    })
  }

  for (const [fileName, code] of allComponentStyles.entries()) {
    const processedCss = await processCssWithPostcss(code, fileName, resolvedConfig, shouldFormat)
    emitter.emitFile({ type: 'asset', fileName, source: processedCss })
  }

  const emittedPageCss = new Map<string, string>()
  for (const { route } of compiledList) {
    const pageUno = pageUnoCss.get(route.htmlFileName)?.trim() ?? ''
    const pageOwn = pageOwnStyles.get(route.htmlFileName)?.trim() ?? ''
    if (!pageUno && !pageOwn) continue

    const pageCssFile = `assets/css/pages/${route.pagePrefix}.css`
    const combinedRaw = [pageUno, pageOwn].filter(Boolean).join('\n\n')
    const formattedPageCss = shouldFormat ? await formatCode(combinedRaw, 'css') : combinedRaw
    const processedPageCss = await processCssWithPostcss(
      formattedPageCss,
      pageCssFile,
      resolvedConfig,
      shouldFormat,
    )
    emitter.emitFile({ type: 'asset', fileName: pageCssFile, source: processedPageCss })
    emittedPageCss.set(route.htmlFileName, pageCssFile)
  }

  const emittedScripts: CompiledAsset[] = []
  for (const [fileName, code] of allScripts.entries()) {
    const transformedJs = await transformJsToTarget(code, fileName, target, shouldFormat)
    emittedScripts.push({ fileName, code: transformedJs })
    emitter.emitFile({ type: 'asset', fileName, source: transformedJs })
  }

  const vendorBindings = collectVendorBindings(emittedScripts, Array.from(allNpmImports))
  const emittedVendorFiles = new Set<string>()
  for (const binding of vendorBindings) {
    const vendorCode = await bundleVendorPackage(binding, resolvedConfig.root, target)
    const vendorFileName = `${VENDOR_JS_DIR}/${binding.fileName}`
    emittedVendorFiles.add(vendorFileName)
    emitter.emitFile({
      type: 'asset',
      fileName: vendorFileName,
      source: vendorCode,
    })
  }
  const emittedScriptMap = new Map(emittedScripts.map((script) => [script.fileName, script.code]))

  let emittedRootIndex = false
  for (const { route, result } of compiledList) {
    const pageCssFile = `assets/css/pages/${route.pagePrefix}.css`
    const styleHrefs: string[] = []
    if (hasUnoCss) {
      styleHrefs.push(resolveAssetHref(UNO_CSS_FILE, route.htmlFileName, explicitBase))
    }
    if (enableTransitions) {
      styleHrefs.push(resolveAssetHref(TRANSITIONS_CSS_FILE, route.htmlFileName, explicitBase))
    }
    for (const style of result.styles) {
      if (style.code.trim().length > 0 && style.fileName !== pageCssFile) {
        styleHrefs.push(resolveAssetHref(style.fileName, route.htmlFileName, explicitBase))
      }
    }
    const emittedPageStyle = emittedPageCss.get(route.htmlFileName)
    if (emittedPageStyle) {
      styleHrefs.push(resolveAssetHref(emittedPageStyle, route.htmlFileName, explicitBase))
    }

    const sharedScript = sharedBatchScripts.get(route.htmlFileName)
    const entryScripts = sharedScript
      ? [sharedScript]
      : getPageEntryScripts(result.scripts, route.pagePrefix)
    const modulePreloadHrefs = collectTransitiveJsPreloads(
      entryScripts,
      emittedScriptMap,
      emittedVendorFiles,
    ).map((fileName) => resolveAssetHref(fileName, route.htmlFileName, explicitBase))
    const scriptSrcs = entryScripts.map((fileName) =>
      resolveAssetHref(fileName, route.htmlFileName, explicitBase),
    )

    const basePrefix = explicitBase ? explicitBase.replace(/^\/+/, '') : ''
    const injected = injectIntoHtmlShell(sourceHtml, {
      bodyHtml: result.html,
      styleHrefs,
      modulePreloadHrefs,
      scriptSrcs,
      speculationRules: enableTransitions,
      meta: result.meta,
      resolveHeadHref: (assetPath) => {
        const normalized =
          basePrefix && assetPath.startsWith(basePrefix)
            ? assetPath.slice(basePrefix.length)
            : assetPath
        return resolveAssetHref(normalized, route.htmlFileName, explicitBase)
      },
    })
    const finalHtml = shouldFormat ? await formatCode(injected, 'html') : injected

    if (route.htmlFileName === 'index.html' && htmlAsset && htmlAsset.type === 'asset') {
      htmlAsset.source = finalHtml
      emittedRootIndex = true
    } else {
      emitter.emitFile({ type: 'asset', fileName: route.htmlFileName, source: finalHtml })
    }
  }

  const extraStaticFiles = await loadStaticFileEntries(staticFiles)
  for (const entry of extraStaticFiles.values()) {
    emitter.emitFile({ type: 'asset', fileName: entry.fileName, source: entry.content })
  }

  if (!emittedRootIndex && htmlAsset) {
    delete bundle['index.html']
  }
}
