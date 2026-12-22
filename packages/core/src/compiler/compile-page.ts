import {
  VueStaticCompileError,
  type CompilePageOptions,
  type CompilePageResult,
  type CompileSfcOptions,
  type CompiledComponent,
} from '../types.js'
import { applyFormatOption } from '../format.js'
import { resolveStaticPropValues } from '../sfc/analyze-script.js'
import { enrichStaticEvalDiagnostic } from '../sfc/macro-decl/static-origin.js'
import { resolvePageMeta } from '../sfc/page-meta/index.js'
import { bindDestructuredPattern } from '../utils/expr.js'
import { CompilePageContext, createRenderBindings, nextScopedCounter } from './context.js'
import {
  collectOrderedPageStyles,
  compileRenderedScript,
  createRawHtmlRenderedStage,
} from './raw-page/index.js'
import { buildDefaultPageContext, resolvePageHref } from './routing/index.js'
import {
  ACTIVE_STYLE_LAYERS,
  registerChildComponentCss,
  registerComponentImportedStyles,
} from './inline/scope-isolation.js'
import {
  buildLayoutProps,
  formatCompiledAssets,
  kebabFromStyleFileName,
  mergePageMeta,
  normalizePagePrefix,
} from './render-helpers.js'
import { renderTemplateNodes, type ChildComponentCompiler } from './static-render.js'
import { hasNonPrimitiveScopeRefBinding } from '../codegen/helpers/erasure/prove-safe.js'
import { computeSharedObjectStaticNames } from '../codegen/helpers/static-folding.js'
import { applyReactivePropsOverlay } from '../codegen/helpers/props/index.js'
import type { InternalCompileArgs, InternalCompileResult } from './variants/binding-types.js'
import {
  collectDynamicPropKeys,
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
    {
      cleanUrls: options.cleanUrls,
      indexRoutes: options.indexRoutes,
      pageContext: buildDefaultPageContext(options, options.metaOverride),
    },
  )
  const formatOption = options.format ?? true
  const pagePrefix = normalizePagePrefix(options.pagePrefix)
  const pageStyleFileName = options.styleFileName || `assets/css/pages/${pagePrefix}.css`
  const pageScriptFileName = options.scriptFileName || `assets/js/pages/${pagePrefix}.js`

  const pageLayer = { imported: [] as string[], components: [] as string[] }
  const layoutLayersByOuter: Array<{ imported: string[]; components: string[] }> = []
  ACTIVE_STYLE_LAYERS.set(ctx, pageLayer)
  let pageRendered: Awaited<ReturnType<typeof renderComponentStage>>
  let finalHtml = ''
  let mergedMeta: ReturnType<typeof mergePageMeta>
  try {
    pageRendered =
      options.rawHtml !== undefined
        ? createRawHtmlRenderedStage(
            ctx,
            options.entryFile,
            options.rawHtml,
            kebabFromStyleFileName(options.styleFileName),
          )
        : await renderComponentStage({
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
    const rawMergedMeta = mergePageMeta(pageRendered.pageMeta, options.metaOverride)
    mergedMeta = options.transformMeta ? options.transformMeta(rawMergedMeta) : rawMergedMeta
    ctx.setResolvedPageMeta(mergedMeta)
    for (let i = (options.layouts ?? []).length - 1; i >= 0; i--) {
      const layoutLayer = { imported: [] as string[], components: [] as string[] }
      ACTIVE_STYLE_LAYERS.set(ctx, layoutLayer)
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
    ACTIVE_STYLE_LAYERS.delete(ctx)
  }

  const { js: rootJs } = compileRenderedScript(
    ctx,
    pageRendered,
    options.entryFile,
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
      options.entryFile,
    ),
    'css',
    formatOption,
    ctx.runtime,
  )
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
  const fmt = options.format ?? true
  const identity = ctx.getIdentity(filePath)
  const c = await compileComponentInternal({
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
    html: await applyFormatOption(c.html, 'html', fmt, ctx.runtime),
    css: c.css.trim() ? await applyFormatOption(c.css, 'css', fmt, ctx.runtime) : c.css,
    js: c.js.trim() ? await applyFormatOption(c.js, 'js', fmt, ctx.runtime) : c.js,
    hasInteraction: c.hasInteraction,
    usedNpmPackages: c.usedNpmPackages,
  }
}

async function renderComponentStage(args: InternalCompileArgs) {
  const { ctx, filePath, passedProps, slots, parentScopeAttr, parentScopeMatcher, isRoot } = args
  const { inlineSource, instanceAttr, preferredKebab, fallthroughLayers, slottedScopes } = args

  const identity = ctx.getIdentity(filePath, preferredKebab, isRoot)
  const { sfc, analyzed: rawAnalyzed } = ctx.loadAndParseSfc(filePath, inlineSource)
  let currentAnalyzed = rawAnalyzed
  try {
    registerComponentImportedStyles(ctx, filePath, rawAnalyzed)
    const baseScope = await loadNeededStaticData(ctx, sfc, rawAnalyzed, filePath)

    const { staticScope, analyzed, pageMeta } = ctx.withRuntime(() => {
      const scope = resolveStaticPropValues(rawAnalyzed, passedProps, baseScope, filePath)
      for (const u of rawAnalyzed.useIdVars) scope[u.name] = ctx.nextUseId()
      for (const d of rawAnalyzed.usePageDecls) {
        Object.assign(scope, bindDestructuredPattern(d.patternSrc, ctx.pageContext, filePath))
      }
      if (!('href' in scope)) {
        scope.href = (target: string, params?: Record<string, string | number>) =>
          resolvePageHref(target, params, {
            rootPrefix: ctx.rootPrefix,
            cleanUrls: ctx.cleanUrls,
            indexRoutes: ctx.indexRoutes,
          })
      }
      const demoted = evaluateStaticConstsWithDemotion(rawAnalyzed, scope, filePath, undefined, sfc)
      currentAnalyzed = demoted
      const sharedObj = computeSharedObjectStaticNames(sfc, demoted, scope)
      const effective = {
        ...demoted,
        ...(hasNonPrimitiveScopeRefBinding(demoted, scope) ? { useSignalRuntime: true } : {}),
        ...(sharedObj.size > 0 ? { sharedObjectStaticNames: sharedObj } : {}),
      }
      const nextAnalyzed = applyReactivePropsOverlay(effective, args.reactivePropKeys)
      return {
        staticScope: scope,
        analyzed: nextAnalyzed,
        pageMeta: resolvePageMeta(nextAnalyzed, scope, filePath),
      }
    })

    const { css, scopedMatcher, slottedMatcher } = registerChildComponentCss(
      ctx,
      filePath,
      sfc,
      identity,
      isRoot,
      inlineSource,
    )
    const scopeAttr = scopedMatcher ? identity.scopeAttr : null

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
  } catch (err) {
    if (err instanceof VueStaticCompileError && err.diagnostic.file === filePath) {
      const enriched = enrichStaticEvalDiagnostic(err.diagnostic, currentAnalyzed)
      if (enriched !== err.diagnostic || !err.diagnostic.frame) {
        throw new VueStaticCompileError(enriched, sfc.source)
      }
    }
    throw err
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
