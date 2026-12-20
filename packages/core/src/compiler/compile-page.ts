import type {
  CompilePageOptions,
  CompilePageResult,
  CompileSfcOptions,
  CompiledAsset,
  CompiledComponent,
} from '../types.js'
import { applyFormatOption } from '../format.js'
import { resolveStaticPropValues } from '../sfc/analyze-script.js'
import { resolvePageMeta } from '../sfc/page-meta/index.js'
import { loadImportedStyles } from './assets/index.js'
import {
  CompilePageContext,
  createRenderBindings,
  nextScopedCounter,
  normalizeIdentityPath,
} from './context.js'
import {
  buildLayoutProps,
  collectRuntimePropNames,
  computeHasInteraction,
  formatCompiledAssets,
  kebabFromStyleFileName,
  mergePageMeta,
  normalizePagePrefix,
} from './render-helpers.js'
import { renderTemplateNodes, type ChildComponentCompiler } from './static-render.js'
import { generateComponentJs } from '../codegen/js-codegen.js'
import { pruneDeadScriptState } from '../codegen/helpers/pruning/index.js'
import { applyReactivePropsOverlay } from '../codegen/helpers/props/index.js'
import type { InternalCompileArgs, InternalCompileResult } from './variants/binding-types.js'
import {
  collectDynamicPropKeys,
  collectReactiveRuntimePropNames,
  createLayoutDefaultSlots,
  finalizeChildCompiledOutput,
  isComponentInteractiveRecursive,
  nextChildInstanceId,
  registerComponentScriptVariant,
} from './variants/component-variants.js'
import { evaluateStaticConstsWithDemotion, loadNeededStaticData } from './variants/static-data.js'

const activeStyleLayers = new WeakMap<
  CompilePageContext,
  { imported: string[]; components: string[] }
>()

export async function compilePage(options: CompilePageOptions): Promise<CompilePageResult> {
  const rootPrefix = options.rootPrefix ?? './'
  const ctx = new CompilePageContext(
    options.resolver,
    options.runtime,
    options.identityRegistry,
    options.compileCache,
    rootPrefix,
  )
  const formatOption = options.format ?? true
  const pagePrefix = normalizePagePrefix(options.pagePrefix)
  const pageStyleFileName = options.styleFileName || `assets/css/pages/${pagePrefix}.css`
  const pageScriptFileName = options.scriptFileName || `assets/js/pages/${pagePrefix}.js`

  const pageLayer = { imported: [] as string[], components: [] as string[] }
  const layoutLayersByOuter: Array<{ imported: string[]; components: string[] }> = []
  activeStyleLayers.set(ctx, pageLayer)
  let pageRendered: Awaited<ReturnType<typeof renderComponentStage>>
  let finalHtml = ''
  let mergedMeta: ReturnType<typeof mergePageMeta>
  try {
    pageRendered = await renderComponentStage({
      ctx,
      filePath: options.entryFile,
      passedProps: { rootPrefix, ...(options.props ?? {}) },
      slots: new Map(),
      parentScopeAttr: null,
      parentScopeMatcher: null,
      isRoot: true,
      preferredKebab: kebabFromStyleFileName(options.styleFileName),
    })
    finalHtml = pageRendered.html
    mergedMeta = mergePageMeta(pageRendered.pageMeta, options.metaOverride)
    for (let i = (options.layouts ?? []).length - 1; i >= 0; i--) {
      const layoutLayer = { imported: [] as string[], components: [] as string[] }
      activeStyleLayers.set(ctx, layoutLayer)
      const lp = buildLayoutProps(rootPrefix, options.routePath, mergedMeta?.title)
      finalHtml = await compileAndRegisterChild(ctx, {
        childFilePath: options.layouts![i]!,
        parentFilePath: options.entryFile,
        passedProps: lp.passed,
        runtimeProps: lp.runtime,
        eventCallbacks: [],
        slots: createLayoutDefaultSlots(finalHtml, pageRendered),
        parentScopeAttr: null,
        parentScopeMatcher: null,
        parentBindings: pageRendered.bindings,
      })
      layoutLayersByOuter.unshift(layoutLayer)
    }
  } finally {
    activeStyleLayers.delete(ctx)
  }

  const { js: rootJs } = compileRenderedScript(
    ctx,
    pageRendered,
    options.entryFile,
    pageScriptFileName,
    true,
  )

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
  if (pageRendered.css.trim()) {
    orderedStyles.push({
      fileName: pageStyleFileName,
      code: pageRendered.css,
      sourceFile: options.entryFile,
    })
  }
  const styles = await formatCompiledAssets(orderedStyles, 'css', formatOption, ctx.runtime)
  const scripts = await formatCompiledAssets(
    [
      ...(rootJs.trim()
        ? [{ fileName: pageScriptFileName, code: rootJs, sourceFile: options.entryFile }]
        : []),
      ...ctx.componentScripts.values(),
    ],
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

export async function compileSfc(
  source: string,
  filePath: string,
  options: CompileSfcOptions = {},
): Promise<CompiledComponent> {
  const ctx = new CompilePageContext(null, options.runtime)
  const formatOption = options.format ?? true
  const identity = ctx.getIdentity(filePath)

  const compiled = await compileComponentInternal({
    ctx,
    filePath,
    passedProps: options.props ?? {},
    slots: new Map(),
    parentScopeAttr: null,
    parentScopeMatcher: null,
    isRoot: true,
    inlineSource: source,
  })

  return {
    id: identity.scopeAttr,
    name: identity.kebabName,
    filePath,
    html: await applyFormatOption(compiled.html, 'html', formatOption, ctx.runtime),
    css: compiled.css.trim()
      ? await applyFormatOption(compiled.css, 'css', formatOption, ctx.runtime)
      : compiled.css,
    js: compiled.js.trim()
      ? await applyFormatOption(compiled.js, 'js', formatOption, ctx.runtime)
      : compiled.js,
    hasInteraction: compiled.hasInteraction,
    usedNpmPackages: compiled.usedNpmPackages,
  }
}

async function renderComponentStage(args: InternalCompileArgs) {
  const { ctx, filePath, passedProps, slots, parentScopeAttr, parentScopeMatcher, isRoot } = args
  const { inlineSource, instanceAttr, preferredKebab, fallthroughLayers, slottedScopes } = args

  const identity = ctx.getIdentity(filePath, preferredKebab, isRoot)
  const { sfc, analyzed: rawAnalyzed } = ctx.loadAndParseSfc(filePath, inlineSource)
  loadImportedStyles(ctx, rawAnalyzed, filePath)
  const activeLayer = activeStyleLayers.get(ctx)
  if (activeLayer && rawAnalyzed.styleImports.length > 0 && ctx.resolver) {
    for (const imp of rawAnalyzed.styleImports) {
      const resolved = ctx.resolver.resolveImport(imp.specifier, filePath)
      const norm = resolved ? normalizeIdentityPath(resolved) : undefined
      for (const [key, asset] of ctx.importedStyles) {
        if (norm && asset.sourceFile && normalizeIdentityPath(asset.sourceFile) === norm) {
          activeLayer.imported.push(key)
          break
        }
      }
    }
  }
  const baseScope = await loadNeededStaticData(ctx, sfc, rawAnalyzed, filePath)

  const { staticScope, analyzed, pageMeta } = ctx.withRuntime(() => {
    const scope = resolveStaticPropValues(rawAnalyzed, passedProps, baseScope, filePath)
    for (const u of rawAnalyzed.useIdVars) scope[u.name] = ctx.nextUseId()
    const effective = evaluateStaticConstsWithDemotion(rawAnalyzed, scope, filePath)
    const nextAnalyzed = applyReactivePropsOverlay(effective, args.reactivePropKeys)
    return {
      staticScope: scope,
      analyzed: nextAnalyzed,
      pageMeta: resolvePageMeta(nextAnalyzed, scope, filePath),
    }
  })

  const { css, scopedMatcher, slottedMatcher } = ctx.compileComponentStyles(
    filePath,
    sfc.styles,
    identity.scopeAttr,
    inlineSource,
  )
  const scopeAttr = scopedMatcher ? identity.scopeAttr : null
  if (!isRoot && css.trim()) {
    if (!ctx.componentStyles.has(identity.kebabName)) {
      ctx.componentStyles.set(identity.kebabName, {
        fileName: `assets/css/components/${identity.kebabName}.css`,
        code: css,
        sourceFile: filePath,
      })
    }
    activeLayer?.components.push(identity.kebabName)
  }

  const bindings = createRenderBindings()
  const html = sfc.templateAst
    ? await renderTemplateNodes(
        sfc.templateAst.children,
        staticScope,
        {
          sfc,
          analyzed,
          staticScope,
          scopeAttr,
          scopeMatcher: scopedMatcher,
          slottedMatcher,
          slottedScopes,
          parentScopeAttr,
          parentScopeMatcher,
          componentPrefix: identity.kebabName,
          isRoot,
          slots,
          bindings,
          pageCtx: ctx,
          instanceAttr,
          fallthroughLayers,
          compileChildComponent: (childArgs) => compileAndRegisterChild(ctx, childArgs),
        },
        new Set(),
        !isRoot,
      )
    : ''

  return {
    identity,
    sfc,
    analyzed,
    staticScope,
    scopeAttr,
    scopeMatcher: scopedMatcher,
    css,
    html,
    bindings,
    pageMeta,
  }
}

async function compileAndRegisterChild(
  ctx: CompilePageContext,
  args: Parameters<ChildComponentCompiler>[0],
): Promise<string> {
  const childId = ctx.getIdentity(args.childFilePath)
  const reactivePropKeys = collectDynamicPropKeys(args.runtimeProps)
  const childMayBeInteractive =
    isComponentInteractiveRecursive(ctx, args.childFilePath) || reactivePropKeys.size > 0
  const childInstanceId = childMayBeInteractive
    ? nextChildInstanceId(
        args.parentBindings,
        childId.kebabName,
        nextScopedCounter,
        args.parentComponentPrefix,
      )
    : undefined

  const childCompiled = await compileComponentInternal({
    ctx,
    filePath: args.childFilePath,
    passedProps: args.passedProps,
    slots: args.slots,
    parentScopeAttr: args.parentScopeAttr,
    parentScopeMatcher: args.parentScopeMatcher,
    isRoot: false,
    instanceAttr: childInstanceId ?? args.forwardedInstanceAttr,
    fallthroughLayers: args.fallthroughLayers,
    reactivePropKeys,
    slottedScopes: args.slottedScopes,
  })

  return finalizeChildCompiledOutput({
    ctx,
    childCompiled,
    childId,
    childInstanceId,
    parentBindings: args.parentBindings,
    parentComponentPrefix: args.parentComponentPrefix,
    parentFilePath: args.parentFilePath,
    childFilePath: args.childFilePath,
    runtimeProps: args.runtimeProps,
    eventCallbacks: args.eventCallbacks,
    forwardedInstanceAttr: args.forwardedInstanceAttr,
    nextScoped: nextScopedCounter,
  })
}

function compileRenderedScript(
  ctx: CompilePageContext,
  rendered: Awaited<ReturnType<typeof renderComponentStage>>,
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
        resolveUtilImportPath: (spec) =>
          ctx.registerLocalModuleImport(spec, filePath, jsFileName, 'utils'),
      }),
    )
    js = jsRes.code
    usedNpmPackages = jsRes.usedNpmPackages
    for (const pkg of usedNpmPackages) ctx.npmImports.add(pkg)
  }
  return { js, hasInteraction, usedNpmPackages, runtimePropNames, reactiveRuntimePropNames }
}

async function compileComponentInternal(args: InternalCompileArgs): Promise<InternalCompileResult> {
  const rendered = await renderComponentStage(args)
  const { ctx, filePath, isRoot } = args
  const compJsFile = isRoot
    ? 'assets/js/pages/index.js'
    : `assets/js/components/${rendered.identity.kebabName}.js`
  const script = compileRenderedScript(ctx, rendered, filePath, compJsFile, isRoot)
  const scriptKebab =
    !isRoot && script.js.trim()
      ? registerComponentScriptVariant(ctx, rendered.identity.kebabName, script.js, filePath)
          .scriptKebab
      : undefined

  return {
    html: rendered.html,
    css: rendered.css,
    scriptKebab,
    pageMeta: rendered.pageMeta,
    ...script,
  }
}
