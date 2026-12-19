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
import { CompilePageContext, createRenderBindings, nextScopedCounter } from './context.js'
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

  const pageRendered = await renderComponentStage({
    ctx,
    filePath: options.entryFile,
    passedProps: { rootPrefix, ...(options.props ?? {}) },
    slots: new Map(),
    parentScopeAttr: null,
    parentScopeMatcher: null,
    isRoot: true,
    preferredKebab: kebabFromStyleFileName(options.styleFileName),
  })

  const pageImportedStyles = [...ctx.importedStyles.values()]
  const pageComponentStyles = [...ctx.componentStyles.values()]
  const layoutImportedByOuter: CompiledAsset[][] = []
  const layoutComponentByOuter: CompiledAsset[][] = []

  let finalHtml = pageRendered.html
  const mergedMeta = mergePageMeta(pageRendered.pageMeta, options.metaOverride)
  const layouts = options.layouts ?? []
  for (let i = layouts.length - 1; i >= 0; i--) {
    const prevImportedCount = ctx.importedStyles.size
    const prevComponentCount = ctx.componentStyles.size
    const layoutPath = layouts[i]!
    const { passed: layoutProps, runtime: layoutRuntimeProps } = buildLayoutProps(
      rootPrefix,
      options.routePath,
      mergedMeta?.title,
    )
    const layoutSlots = createLayoutDefaultSlots(finalHtml, pageRendered)
    finalHtml = await compileAndRegisterChild(ctx, {
      childFilePath: layoutPath,
      parentFilePath: options.entryFile,
      passedProps: layoutProps,
      runtimeProps: layoutRuntimeProps,
      eventCallbacks: [],
      slots: layoutSlots,
      parentScopeAttr: null,
      parentScopeMatcher: null,
      parentBindings: pageRendered.bindings,
    })
    layoutImportedByOuter.unshift([...ctx.importedStyles.values()].slice(prevImportedCount))
    layoutComponentByOuter.unshift([...ctx.componentStyles.values()].slice(prevComponentCount))
  }

  const pageAnalyzed = ctx.withRuntime(() =>
    pruneDeadScriptState(pageRendered.sfc, pageRendered.analyzed, pageRendered.bindings),
  )
  const rootHasInteraction = computeHasInteraction(pageAnalyzed, pageRendered.bindings)
  let rootJs = ''
  if (rootHasInteraction) {
    const jsRes = ctx.withRuntime(() => {
      const runtimePropNames = collectRuntimePropNames(
        pageRendered.sfc,
        pageAnalyzed,
        pageRendered.bindings,
      )
      const localModuleImportMap = ctx.resolveLocalBrowserImports(
        pageAnalyzed,
        options.entryFile,
        pageScriptFileName,
      )
      return generateComponentJs({
        sfc: pageRendered.sfc,
        analyzed: pageAnalyzed,
        bindings: pageRendered.bindings,
        staticScope: pageRendered.staticScope,
        isRoot: true,
        componentPascalName: pageRendered.identity.pascalName,
        scopeAttr: pageRendered.scopeAttr,
        scopeMatcher: pageRendered.scopeMatcher,
        runtimePropNames,
        jsFileName: pageScriptFileName,
        localModuleImportMap,
        resolveUtilImportPath: (spec) =>
          ctx.registerLocalModuleImport(spec, options.entryFile, pageScriptFileName, 'utils'),
      })
    })
    rootJs = jsRes.code
    for (const pkg of jsRes.usedNpmPackages) ctx.npmImports.add(pkg)
  }

  const orderedStyles: CompiledAsset[] = [
    ...layoutImportedByOuter.flat(),
    ...pageImportedStyles,
    ...layoutComponentByOuter.flat(),
    ...pageComponentStyles,
    ...(pageRendered.css.trim()
      ? [{ fileName: pageStyleFileName, code: pageRendered.css, sourceFile: options.entryFile }]
      : []),
  ]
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
  const { inlineSource, instanceAttr, preferredKebab, fallthroughLayers } = args

  const identity = ctx.getIdentity(filePath, preferredKebab, isRoot)
  const { sfc, analyzed: rawAnalyzed } = ctx.loadAndParseSfc(filePath, inlineSource)
  loadImportedStyles(ctx, rawAnalyzed, filePath)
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

  const { css, scopedMatcher } = ctx.compileComponentStyles(
    filePath,
    sfc.styles,
    identity.scopeAttr,
    inlineSource,
  )
  const scopeAttr = scopedMatcher ? identity.scopeAttr : null
  if (!isRoot && css.trim() && !ctx.componentStyles.has(identity.kebabName)) {
    ctx.componentStyles.set(identity.kebabName, {
      fileName: `assets/css/components/${identity.kebabName}.css`,
      code: css,
      sourceFile: filePath,
    })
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
  const {
    childFilePath,
    parentFilePath,
    parentComponentPrefix,
    passedProps,
    runtimeProps,
    eventCallbacks,
    slots,
  } = args
  const { parentScopeAttr, parentScopeMatcher, parentBindings, fallthroughLayers } = args
  const { forwardedInstanceAttr } = args
  const childId = ctx.getIdentity(childFilePath)
  const reactivePropKeys = collectDynamicPropKeys(runtimeProps)
  const childMayBeInteractive =
    isComponentInteractiveRecursive(ctx, childFilePath) || reactivePropKeys.size > 0
  const childInstanceId = childMayBeInteractive
    ? nextChildInstanceId(
        parentBindings,
        childId.kebabName,
        nextScopedCounter,
        parentComponentPrefix,
      )
    : undefined

  const childCompiled = await compileComponentInternal({
    ctx,
    filePath: childFilePath,
    passedProps,
    slots,
    parentScopeAttr,
    parentScopeMatcher,
    isRoot: false,
    instanceAttr: childInstanceId ?? forwardedInstanceAttr,
    fallthroughLayers,
    reactivePropKeys,
  })

  return finalizeChildCompiledOutput({
    ctx,
    childCompiled,
    childId,
    childInstanceId,
    parentBindings,
    parentComponentPrefix,
    parentFilePath,
    childFilePath,
    runtimeProps,
    eventCallbacks,
    forwardedInstanceAttr,
    nextScoped: nextScopedCounter,
  })
}

async function compileComponentInternal(args: InternalCompileArgs): Promise<InternalCompileResult> {
  const rendered = await renderComponentStage(args)
  const { ctx, filePath, isRoot } = args
  const prunedAnalyzed = ctx.withRuntime(() =>
    pruneDeadScriptState(rendered.sfc, rendered.analyzed, rendered.bindings),
  )
  const hasInteraction = computeHasInteraction(prunedAnalyzed, rendered.bindings)
  const runtimePropNames = ctx.withRuntime(() =>
    collectRuntimePropNames(rendered.sfc, prunedAnalyzed, rendered.bindings),
  )
  const reactiveRuntimePropNames = collectReactiveRuntimePropNames(prunedAnalyzed, runtimePropNames)

  let js = ''
  let scriptKebab: string | undefined
  let usedNpmPackages: string[] = []

  if (hasInteraction) {
    const compJsFile = isRoot
      ? 'assets/js/pages/index.js'
      : `assets/js/components/${rendered.identity.kebabName}.js`
    const compLocalMap = ctx.resolveLocalBrowserImports(prunedAnalyzed, filePath, compJsFile)
    const jsRes = ctx.withRuntime(() =>
      generateComponentJs({
        sfc: rendered.sfc,
        analyzed: prunedAnalyzed,
        bindings: rendered.bindings,
        staticScope: rendered.staticScope,
        isRoot,
        componentPascalName: rendered.identity.pascalName,
        scopeAttr: rendered.scopeAttr,
        scopeMatcher: rendered.scopeMatcher,
        runtimePropNames,
        jsFileName: compJsFile,
        localModuleImportMap: compLocalMap,
        resolveUtilImportPath: (spec) =>
          ctx.registerLocalModuleImport(spec, filePath, compJsFile, 'utils'),
      }),
    )
    js = jsRes.code
    usedNpmPackages = jsRes.usedNpmPackages
    for (const pkg of usedNpmPackages) ctx.npmImports.add(pkg)

    if (!isRoot && js.trim()) {
      const reg = registerComponentScriptVariant(ctx, rendered.identity.kebabName, js, filePath)
      scriptKebab = reg.scriptKebab
    }
  }

  return {
    html: rendered.html,
    css: rendered.css,
    js,
    scriptKebab,
    hasInteraction,
    usedNpmPackages,
    runtimePropNames,
    reactiveRuntimePropNames,
    pageMeta: rendered.pageMeta,
  }
}
