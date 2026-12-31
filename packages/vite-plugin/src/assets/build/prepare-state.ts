import {
  DOM_RUNTIME_PACKAGE,
  extractSharedDomHelperImports,
  type CompiledAsset,
  type ComponentIdentityRegistry,
} from '@vue-static-template/core'
import type { ResolvedConfig } from 'vite'
import { scanPages } from '../../pages.js'
import type { ModuleLoader } from '../../resolver.js'
import {
  buildI18nSiteRoutesIndex,
  resolveI18nOptions,
  type I18nSiteRoutesIndex,
} from '../../routing/i18n.js'
import type {
  CachedPageCompilation,
  ContentExtension,
  PageRoute,
  VueStaticI18nOptions,
} from '../../types.js'
import { compileRoutesBounded } from '../dep-graph/concurrency.js'
import { deduplicateComponentScriptVariants } from '../helpers/component-variants.js'
import { collectDeduplicatedLocalModules, deduplicateBatchEntryScripts } from '../post-process.js'
import type { TimingRecorder } from '../timings/index.js'
import { rewriteVendorImportsToBare } from '../vendor.js'
import { DEFAULT_LAYOUT_PATHS } from './layout-paths.js'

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

export function getPageEntryScripts(scripts: CompiledAsset[], pagePrefix: string): string[] {
  const nonEmpty = scripts.filter((s) => s.code.trim().length > 0)
  if (nonEmpty.length === 0) return []
  const pageEntry = `${DEFAULT_LAYOUT_PATHS.jsPagesPrefix}${pagePrefix}.js`
  if (nonEmpty.some((s) => s.fileName === pageEntry)) return [pageEntry]
  return nonEmpty.map((s) => s.fileName)
}

export async function prepareBuildState(params: {
  root: string
  pagesDirOption: string
  cleanUrls: boolean
  aliases: ResolvedConfig['resolve']['alias']
  compileRoute: (
    route: PageRoute,
    i18nSiteIndex?: I18nSiteRoutesIndex,
  ) => Promise<CachedPageCompilation>
  identityRegistry?: ComponentIdentityRegistry
  loadModule?: ModuleLoader
  knownVendorByPath?: Map<string, string>
  extensions?: readonly ContentExtension[]
  i18n?: VueStaticI18nOptions
  concurrency?: number
  timings?: TimingRecorder
}): Promise<PreparedBuildState> {
  const timings = params.timings
  const stopScan = timings?.start('scanPages')
  const routes = await scanPages(
    params.root,
    params.pagesDirOption,
    params.cleanUrls,
    params.aliases,
    params.loadModule,
    params.extensions,
    params.i18n ? { i18n: params.i18n } : undefined,
  )
  stopScan?.({ count: routes.length })
  const i18nSiteIndex = buildI18nSiteRoutesIndex(routes, resolveI18nOptions(params.i18n))
  const stopCompile = timings?.start('compileRoutes')
  const compiledList = await compileRoutesBounded({
    routes,
    compileRoute: (route) => params.compileRoute(route, i18nSiteIndex),
    identityRegistry: params.identityRegistry,
    concurrency: params.concurrency,
  })
  stopCompile?.({ count: compiledList.length })

  const stopDedupe = timings?.start('postProcessScripts')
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
  stopDedupe?.()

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
