import { generateComponentJs } from '../../codegen/js-codegen.js'
import { pruneDeadScriptState } from '../../codegen/helpers/pruning/index.js'
import { analyzeScript, type AnalyzedScript } from '../../sfc/analyze-script.js'
import { parseSfc, type ParsedSfc } from '../../sfc/parse.js'
import type { CompiledAsset } from '../../types.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import {
  createRenderBindings,
  type CompilePageContext,
  type ComponentRenderBindings,
} from '../context.js'
import { collectRuntimePropNames, computeHasInteraction } from '../render-helpers.js'
import { collectReactiveRuntimePropNames } from '../variants/component-variants.js'

export interface RenderedStageLike {
  identity: { pascalName: string; kebabName: string }
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  staticScope: Record<string, unknown>
  scopeAttr: string | null
  scopeMatcher: ScopedCssMatcher | null
  bindings: ComponentRenderBindings
}

export function compileRenderedScript(
  ctx: CompilePageContext,
  rendered: RenderedStageLike,
  filePath: string,
  jsFileName: string,
  isRoot: boolean,
) {
  const pruned = ctx.withRuntime(() =>
    pruneDeadScriptState(rendered.sfc, rendered.analyzed, rendered.bindings),
  )
  const hasInteraction = computeHasInteraction(pruned, rendered.bindings)
  const runtimePropNames = ctx.withRuntime(() =>
    collectRuntimePropNames(rendered.sfc, pruned, rendered.bindings),
  )
  const reactiveRuntimePropNames = collectReactiveRuntimePropNames(pruned, runtimePropNames)
  let js = ''
  let usedNpmPackages: string[] = []
  let needsRootPrefix = false
  if (hasInteraction) {
    const localModuleImportMap = ctx.resolveLocalBrowserImports(pruned, filePath, jsFileName)
    const jsRes = ctx.withRuntime(() =>
      generateComponentJs({
        sfc: rendered.sfc,
        analyzed: pruned,
        bindings: rendered.bindings,
        staticScope: rendered.staticScope,
        isRoot,
        componentPascalName: rendered.identity.pascalName,
        scopeAttr: rendered.scopeAttr,
        scopeMatcher: rendered.scopeMatcher,
        runtimePropNames,
        jsFileName,
        localModuleImportMap,
        resolveUtilImportPath: (spec, importerFile) =>
          ctx.registerLocalModuleImport(spec, importerFile ?? filePath, jsFileName, 'utils'),
        rootPrefix: ctx.rootPrefix,
        cleanUrls: ctx.cleanUrls,
        indexRoutes: ctx.indexRoutes,
      }),
    )
    js = jsRes.code
    usedNpmPackages = jsRes.usedNpmPackages
    needsRootPrefix = Boolean(jsRes.needsRootPrefix)
    for (const pkg of usedNpmPackages) ctx.npmImports.add(pkg)
  }
  return {
    js,
    hasInteraction,
    usedNpmPackages,
    runtimePropNames,
    reactiveRuntimePropNames,
    ...(needsRootPrefix ? { needsRootPrefix } : {}),
  }
}

export function createRawHtmlRenderedStage(
  ctx: CompilePageContext,
  entryFile: string,
  rawHtml: string,
  preferredKebab?: string,
) {
  ctx.usedFiles.add(entryFile)
  const identity = ctx.getIdentity(entryFile, preferredKebab, true)
  const sfc = parseSfc('<template></template>', entryFile)
  const analyzed = analyzeScript(sfc)
  return {
    identity,
    sfc,
    analyzed,
    staticScope: {} as Record<string, unknown>,
    scopeAttr: null as string | null,
    scopeMatcher: null,
    css: '',
    html: rawHtml,
    bindings: createRenderBindings(),
    pageMeta: undefined,
  }
}

export function collectOrderedPageStyles(
  ctx: CompilePageContext,
  layoutLayersByOuter: Array<{ imported: string[]; components: string[] }>,
  pageLayer: { imported: string[]; components: string[] },
  pageCss: string,
  pageStyleFileName: string,
  entryFile: string,
): CompiledAsset[] {
  const seenStyles = new Set<string>()
  const orderedStyles: CompiledAsset[] = []
  const pushStyle = (key: string, asset: CompiledAsset | undefined) => {
    if (asset && !seenStyles.has(key)) {
      seenStyles.add(key)
      orderedStyles.push(asset)
    }
  }
  for (const layer of [...layoutLayersByOuter, pageLayer]) {
    for (const k of layer.imported) pushStyle(k, ctx.importedStyles.get(k))
    for (const k of layer.components) pushStyle(`c:${k}`, ctx.componentStyles.get(k))
  }
  if (pageCss.trim()) {
    orderedStyles.push({
      fileName: pageStyleFileName,
      code: pageCss,
      sourceFile: entryFile,
      baseFileName: pageStyleFileName,
    })
  }
  return orderedStyles
}
