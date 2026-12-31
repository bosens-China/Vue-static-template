import { applyFormatOption } from '../../format.js'
import { generateComponentJs } from '../../codegen/js-codegen.js'
import {
  buildStandaloneMountModule,
  needsOwnerScope,
} from '../../codegen/helpers/dynamic-mount/child-export.js'
import { pruneDeadScriptState } from '../../codegen/helpers/pruning/index.js'
import { assertValidGeneratedJs } from '../../codegen/helpers/shared-transform.js'
import { REACTIVITY_RUNTIME_PACKAGE } from '../../macros.js'
import type { FormatOption } from '../../runtime/adapter.js'
import { analyzeScript, type AnalyzedScript } from '../../sfc/analyze-script.js'
import { parseSfc, type ParsedSfc } from '../../sfc/parse.js'
import type { CompilePageResult, CompiledAsset, OwnerStackFrame, PageMeta } from '../../types.js'
import type { ScopedCssMatcher } from '../../utils/css-match.js'
import {
  createRenderBindings,
  type CompilePageContext,
  type ComponentRenderBindings,
} from '../context.js'
import {
  collectRuntimePropNames,
  computeHasInteraction,
  formatCompiledAssets,
} from '../render-helpers.js'
import type { LiftedI18nProp } from '../routing/i18n-lift.js'
import {
  collectReactiveRuntimePropNames,
  registerComponentScriptVariant,
} from '../variants/component-variants.js'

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
  let needsLocale = false
  let liftedI18nProps: readonly LiftedI18nProp[] | undefined
  let returnsStop = false
  let hasSecondParam = false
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
        i18n: ctx.i18n,
        locale: ctx.pageContext.locale,
      }),
    )
    js = jsRes.code
    usedNpmPackages = jsRes.usedNpmPackages
    needsRootPrefix = Boolean(jsRes.needsRootPrefix)
    needsLocale = Boolean(jsRes.needsLocale)
    liftedI18nProps = jsRes.liftedI18nProps
    returnsStop = Boolean(jsRes.returnsStop)
    hasSecondParam = Boolean(jsRes.hasSecondParam)
    for (const pkg of usedNpmPackages) ctx.npmImports.add(pkg)
  }
  return {
    js,
    hasInteraction,
    usedNpmPackages,
    runtimePropNames,
    reactiveRuntimePropNames,
    needsOwnerScope: needsOwnerScope(pruned, rendered.bindings.childInits),
    returnsStop,
    hasSecondParam,
    ...(needsRootPrefix ? { needsRootPrefix } : {}),
    ...(needsLocale ? { needsLocale } : {}),
    ...(liftedI18nProps?.length ? { liftedI18nProps } : {}),
  }
}

export function registerComponentAndMountScripts(params: {
  ctx: CompilePageContext
  rendered: RenderedStageLike & { html: string }
  filePath: string
  isRoot: boolean
  emitMountFactory?: boolean
  script: ReturnType<typeof compileRenderedScript>
}): string | undefined {
  const { ctx, rendered, filePath, isRoot, emitMountFactory, script } = params
  if (isRoot) return undefined
  const ownerStack = ctx.snapshotOwnerStack()
  const initKebab = script.js.trim()
    ? registerComponentScriptVariant(
        ctx,
        rendered.identity.kebabName,
        script.js,
        filePath,
        ownerStack,
      ).scriptKebab
    : undefined
  if (!emitMountFactory) return initKebab
  const mountMod = buildStandaloneMountModule({
    componentPascalName: rendered.identity.pascalName,
    templateHtml: rendered.html,
    initScriptKebab: initKebab,
    hasSecondParam: script.hasSecondParam,
    useOwnerScope: script.needsOwnerScope,
  })
  ctx.withRuntime(() => assertValidGeneratedJs(mountMod.code, filePath))
  if (mountMod.usesReactivity) ctx.npmImports.add(REACTIVITY_RUNTIME_PACKAGE)
  return registerComponentScriptVariant(
    ctx,
    `${rendered.identity.kebabName}-mount`,
    mountMod.code,
    filePath,
    ownerStack,
  ).scriptKebab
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

export async function assembleCompilePageResult(params: {
  ctx: CompilePageContext
  finalHtml: string
  pageRendered: RenderedStageLike & { css: string }
  layoutLayersByOuter: Array<{ imported: string[]; components: string[] }>
  pageLayer: { imported: string[]; components: string[] }
  entryFile: string
  pageStyleFileName: string
  pageScriptFileName: string
  rootFrame: OwnerStackFrame
  mergedMeta: PageMeta | undefined
  formatOption: FormatOption
}): Promise<CompilePageResult> {
  const {
    ctx,
    finalHtml,
    pageRendered,
    layoutLayersByOuter,
    pageLayer,
    entryFile,
    pageStyleFileName,
    pageScriptFileName,
    rootFrame,
    mergedMeta,
    formatOption,
  } = params
  const { js: rootJs } = compileRenderedScript(
    ctx,
    pageRendered,
    entryFile,
    pageScriptFileName,
    true,
  )
  const styles = await formatCompiledAssets(
    collectOrderedPageStyles(
      ctx,
      layoutLayersByOuter,
      pageLayer,
      pageRendered.css,
      pageStyleFileName,
      entryFile,
    ),
    'css',
    formatOption,
    ctx.runtime,
  )
  const rootAsset: CompiledAsset[] = rootJs.trim()
    ? [
        {
          fileName: pageScriptFileName,
          code: rootJs,
          sourceFile: entryFile,
          ownerChains: [[{ ...rootFrame }]],
        },
      ]
    : []
  const scripts = await formatCompiledAssets(
    [...rootAsset, ...ctx.componentScripts.values()],
    'js',
    formatOption,
    ctx.runtime,
  )
  const result: CompilePageResult = {
    html: await applyFormatOption(finalHtml, 'html', formatOption, ctx.runtime),
    styles,
    scripts,
    npmImports: [...ctx.npmImports],
    usedFiles: [...ctx.usedFiles],
  }
  if (ctx.localModules.size > 0) result.localModules = [...ctx.localModules.values()]
  if (ctx.warnings.length > 0) result.warnings = [...ctx.warnings]
  if (mergedMeta) result.meta = mergedMeta
  return result
}
