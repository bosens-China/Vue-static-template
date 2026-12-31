import {
  VueStaticCompileError,
  type CompilePageOptions,
  type CompilePageResult,
  type CompileSfcOptions,
  type CompiledComponent,
  type OwnerStackFrame,
} from '../types.js'
import { attachOwnerStackToDiagnostic } from '../diagnostics/owner-stack.js'
import { applyFormatOption } from '../format.js'
import { resolveStaticPropValues } from '../sfc/analyze-script.js'
import { enrichStaticEvalDiagnostic } from '../sfc/macro-decl/static-origin.js'
import { resolvePageMeta } from '../sfc/page-meta/index.js'
import { bindDestructuredPattern } from '../utils/expr.js'
import { CompilePageContext, createRenderBindings, nextScopedCounter } from './context.js'
import {
  assembleCompilePageResult,
  compileRenderedScript,
  createRawHtmlRenderedStage,
  registerComponentAndMountScripts,
} from './raw-page/index.js'
import { buildDefaultPageContext, createScopedPageHref } from './routing/index.js'
import { collectExcludedLocaleStaticNames } from './routing/i18n-lift.js'
import {
  ACTIVE_STYLE_LAYERS,
  registerChildComponentCss,
  registerComponentImportedStyles,
} from './inline/scope-isolation.js'
import {
  buildLayoutProps,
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
} from './variants/component-variants.js'
import { buildStaticSlotsMap } from './variants/slot-for.js'
import { evaluateStaticConstsWithDemotion, loadNeededStaticData } from './variants/static-data.js'
import { probeLocalComposables } from './variants/probe/composable-probe.js'
import {
  collectUndefinedReactivePropConstNames,
  runDynamicMountChildCompile,
  runDynamicMountChildPrerender,
} from './dynamic-mount/prepare.js'

function rethrowWithOwnerStack(err: unknown, stack: readonly OwnerStackFrame[]): never {
  if (err instanceof VueStaticCompileError) {
    const withStack = attachOwnerStackToDiagnostic(err.diagnostic, stack)
    if (withStack !== err.diagnostic) throw new VueStaticCompileError(withStack)
  }
  throw err
}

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
      i18n: options.i18n,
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
  const preferredRootKebab = kebabFromStyleFileName(options.styleFileName)
  const rootIdentity = ctx.getIdentity(options.entryFile, preferredRootKebab, true)
  const rootFrame: OwnerStackFrame = {
    file: options.entryFile,
    componentName: rootIdentity.pascalName,
    ...(options.routePath !== undefined ? { routePath: options.routePath } : {}),
  }
  ctx.pushOwnerFrame(rootFrame)
  let pageRendered: Awaited<ReturnType<typeof renderComponentStage>>
  let finalHtml = ''
  let mergedMeta: ReturnType<typeof mergePageMeta>
  try {
    pageRendered =
      options.inlineSource === undefined && options.rawHtml !== undefined
        ? createRawHtmlRenderedStage(ctx, options.entryFile, options.rawHtml, preferredRootKebab)
        : await renderComponentStage({
            ctx,
            filePath: options.entryFile,
            passedProps: { rootPrefix, ...(options.props ?? {}) },
            slots: new Map(),
            parentScopeAttr: null,
            parentScopeMatcher: null,
            isRoot: true,
            ...(options.inlineSource !== undefined ? { inlineSource: options.inlineSource } : {}),
            preferredKebab: preferredRootKebab,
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
  } catch (err) {
    rethrowWithOwnerStack(err, ctx.ownerStack)
  } finally {
    ctx.popOwnerFrame()
    ACTIVE_STYLE_LAYERS.delete(ctx)
  }

  return assembleCompilePageResult({
    ctx,
    finalHtml,
    pageRendered,
    layoutLayersByOuter,
    pageLayer,
    entryFile: options.entryFile,
    pageStyleFileName,
    pageScriptFileName,
    rootFrame,
    mergedMeta,
    formatOption,
  })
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
      for (const u of rawAnalyzed.useIdVars) scope[u.name] = ctx.nextUseId(filePath)
      for (const d of rawAnalyzed.usePageDecls) {
        Object.assign(scope, bindDestructuredPattern(d.patternSrc, ctx.pageContext, filePath))
      }
      if (!('href' in scope)) {
        scope.href = createScopedPageHref({
          rootPrefix: ctx.rootPrefix,
          cleanUrls: ctx.cleanUrls,
          indexRoutes: ctx.indexRoutes,
          i18n: ctx.i18n,
          locale: ctx.pageContext.locale,
        })
      }
      const demoted = evaluateStaticConstsWithDemotion(
        rawAnalyzed,
        scope,
        filePath,
        collectUndefinedReactivePropConstNames(rawAnalyzed, scope, args.reactivePropKeys),
        sfc,
      )
      currentAnalyzed = demoted
      scope.$slots = buildStaticSlotsMap(slots)
      const sharedObj = computeSharedObjectStaticNames(sfc, demoted, scope)
      const excludedLocale = collectExcludedLocaleStaticNames(
        demoted,
        isRoot,
        Boolean(ctx.i18n || ctx.pageContext.locale !== undefined),
      )
      const effective = {
        ...demoted,
        ...(hasNonPrimitiveScopeRefBinding(demoted, scope) ? { useSignalRuntime: true } : {}),
        ...(sharedObj.size > 0 ? { sharedObjectStaticNames: sharedObj } : {}),
        ...(excludedLocale.size > 0 ? { excludedLocaleStaticNames: excludedLocale } : {}),
      }
      const nextAnalyzed = applyReactivePropsOverlay(effective, args.reactivePropKeys)
      return {
        staticScope: scope,
        analyzed: nextAnalyzed,
        pageMeta: resolvePageMeta(nextAnalyzed, scope, filePath),
      }
    })

    const probedComposableValues = probeLocalComposables(ctx, sfc, analyzed, staticScope, filePath)
    const effectiveAnalyzed =
      probedComposableValues.size > 0 ? { ...analyzed, probedComposableValues } : analyzed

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
            analyzed: effectiveAnalyzed,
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
            compileDynamicMountChild: (a) =>
              runDynamicMountChildCompile(ctx, a, compileComponentInternal),
            prerenderDynamicMountChild: (a) =>
              runDynamicMountChildPrerender(ctx, a, renderComponentStage),
          },
          new Set(),
          !isRoot,
        )
      : ''

    return {
      identity,
      sfc,
      analyzed: effectiveAnalyzed,
      staticScope,
      scopeAttr,
      scopeMatcher: scopedMatcher,
      css,
      html,
      bindings,
      pageMeta,
    }
  } catch (err) {
    if (err instanceof VueStaticCompileError) {
      const isSelf = err.diagnostic.file === filePath
      const enriched = isSelf
        ? enrichStaticEvalDiagnostic(err.diagnostic, currentAnalyzed)
        : err.diagnostic
      const withStack = attachOwnerStackToDiagnostic(enriched, ctx.ownerStack)
      if (withStack !== err.diagnostic || (isSelf && !err.diagnostic.frame)) {
        throw new VueStaticCompileError(withStack, isSelf ? sfc.source : undefined)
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
  ctx.pushOwnerFrame({ file: args.childFilePath, componentName: childId.pascalName })
  try {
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
      hydrateStrategy: args.hydrateStrategy,
      nextScoped: nextScopedCounter,
    })
  } catch (err) {
    rethrowWithOwnerStack(err, ctx.ownerStack)
  } finally {
    ctx.popOwnerFrame()
  }
}

async function compileComponentInternal(args: InternalCompileArgs): Promise<InternalCompileResult> {
  const rendered = await renderComponentStage(args)
  const { ctx, filePath, isRoot, emitMountFactory } = args
  const compJsFile = isRoot
    ? 'assets/js/pages/index.js'
    : `assets/js/components/${rendered.identity.kebabName}.js`
  const script = compileRenderedScript(ctx, rendered, filePath, compJsFile, isRoot)
  const scriptKebab = registerComponentAndMountScripts({
    ctx,
    rendered,
    filePath,
    isRoot,
    emitMountFactory,
    script,
  })

  return {
    html: rendered.html,
    css: rendered.css,
    scriptKebab,
    pageMeta: rendered.pageMeta,
    ...script,
  }
}
