import type {
  CompilePageOptions,
  CompilePageResult,
  CompileSfcOptions,
  CompiledComponent,
  PageMeta,
} from '../types.js'
import { applyFormatOption } from '../format.js'
import { compileStylesWithMatcher } from '../sfc/style.js'
import { resolveStaticPropValues } from '../sfc/analyze-script.js'
import type { ScopedCssMatcher } from '../utils/css-match.js'
import { evaluateStaticExpression } from '../utils/expr.js'
import { CompilePageContext, createRenderBindings } from './context.js'
import {
  buildLayoutProps,
  collectRuntimePropNames,
  computeHasInteraction,
  formatCompiledAssets,
  isComponentInteractiveStaticCheck,
  kebabFromStyleFileName,
  loadComponentStaticData,
  mergePageMeta,
  normalizePagePrefix,
} from './render-helpers.js'
import {
  renderTemplateNodes,
  type ChildComponentCompiler,
  type SlotEntry,
} from './static-render.js'
import { generateComponentJs } from '../codegen/js-codegen.js'
import type { FallthroughLayer } from './fallthrough/index.js'

export async function compilePage(options: CompilePageOptions): Promise<CompilePageResult> {
  const ctx = new CompilePageContext(options.resolver, options.runtime)
  const formatOption = options.format ?? true
  const pagePrefix = normalizePagePrefix(options.pagePrefix)
  const rootPrefix = options.rootPrefix ?? './'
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

  let finalHtml = pageRendered.html
  const mergedMeta = mergePageMeta(pageRendered.pageMeta, options.metaOverride)
  const layouts = options.layouts ?? []
  for (let i = layouts.length - 1; i >= 0; i--) {
    const layoutPath = layouts[i]!
    const { passed: layoutProps, runtime: layoutRuntimeProps } = buildLayoutProps(
      rootPrefix,
      options.routePath,
      mergedMeta?.title,
    )
    const layoutSlots = new Map<string, SlotEntry>([
      [
        'default',
        {
          propsParam: null,
          nodes: [],
          rawHtml: finalHtml,
          parentScope: pageRendered.staticScope,
          parentScopeAttr: pageRendered.scopeAttr,
          parentScopeMatcher: pageRendered.scopeMatcher,
          parentComponentPrefix: pageRendered.identity.kebabName,
          parentIsRoot: true,
          parentReactiveVars: pageRendered.analyzed.reactiveVarNames,
          parentBindings: pageRendered.bindings,
          parentSfc: pageRendered.sfc,
          parentAnalyzed: pageRendered.analyzed,
          parentSlots: new Map(),
        },
      ],
    ])
    finalHtml = await compileAndRegisterChild(ctx, {
      childFilePath: layoutPath,
      passedProps: layoutProps,
      runtimeProps: layoutRuntimeProps,
      eventCallbacks: [],
      slots: layoutSlots,
      parentScopeAttr: null,
      parentScopeMatcher: null,
      parentBindings: pageRendered.bindings,
    })
  }

  const rootHasInteraction = computeHasInteraction(pageRendered.analyzed, pageRendered.bindings)
  let rootJs = ''
  if (rootHasInteraction) {
    const jsRes = ctx.withRuntime(() => {
      const runtimePropNames = collectRuntimePropNames(
        pageRendered.sfc,
        pageRendered.analyzed,
        pageRendered.bindings,
      )
      const localModuleImportMap = ctx.resolveLocalBrowserImports(
        pageRendered.analyzed,
        options.entryFile,
        pageScriptFileName,
      )
      return generateComponentJs({
        sfc: pageRendered.sfc,
        analyzed: pageRendered.analyzed,
        bindings: pageRendered.bindings,
        staticScope: pageRendered.staticScope,
        isRoot: true,
        componentPascalName: pageRendered.identity.pascalName,
        scopeAttr: pageRendered.scopeAttr,
        scopeMatcher: pageRendered.scopeMatcher,
        runtimePropNames,
        jsFileName: pageScriptFileName,
        localModuleImportMap,
      })
    })
    rootJs = jsRes.code
    for (const pkg of jsRes.usedNpmPackages) ctx.npmImports.add(pkg)
  }

  const styles = await formatCompiledAssets(
    [
      ...ctx.componentStyles.values(),
      ...(pageRendered.css.trim() ? [{ fileName: pageStyleFileName, code: pageRendered.css }] : []),
    ],
    'css',
    formatOption,
    ctx.runtime,
  )
  const scripts = await formatCompiledAssets(
    [
      ...(rootJs.trim() ? [{ fileName: pageScriptFileName, code: rootJs }] : []),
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

interface InternalCompileArgs {
  ctx: CompilePageContext
  filePath: string
  passedProps: Record<string, unknown>
  slots: Map<string, SlotEntry>
  parentScopeAttr: string | null
  parentScopeMatcher: ScopedCssMatcher | null
  isRoot: boolean
  inlineSource?: string
  instanceAttr?: string
  preferredKebab?: string
  fallthroughLayers?: FallthroughLayer[]
}

async function renderComponentStage(args: InternalCompileArgs) {
  const { ctx, filePath, passedProps, slots, parentScopeAttr, parentScopeMatcher, isRoot } = args
  const { inlineSource, instanceAttr, preferredKebab, fallthroughLayers } = args

  const identity = ctx.getIdentity(filePath, preferredKebab)
  const { sfc, analyzed } = ctx.loadAndParseSfc(filePath, inlineSource)
  const baseScope = await loadComponentStaticData(ctx, analyzed, filePath)

  const staticScope = ctx.withRuntime(() => {
    const scope = resolveStaticPropValues(analyzed, passedProps, baseScope, filePath)
    for (const u of analyzed.useIdVars) scope[u.name] = ctx.nextUseId()
    for (const sc of analyzed.staticConsts) {
      scope[sc.name] = evaluateStaticExpression(sc.initExpr, scope, filePath)
    }
    return scope
  })

  const { css, scopedMatcher } = compileStylesWithMatcher(sfc.styles, identity.scopeAttr)
  const scopeAttr = scopedMatcher ? identity.scopeAttr : null
  if (!isRoot && css.trim() && !ctx.componentStyles.has(identity.kebabName)) {
    ctx.componentStyles.set(identity.kebabName, {
      fileName: `assets/css/components/${identity.kebabName}.css`,
      code: css,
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
    pageMeta: analyzed.pageMeta,
  }
}

async function compileAndRegisterChild(
  ctx: CompilePageContext,
  args: Parameters<ChildComponentCompiler>[0],
): Promise<string> {
  const { childFilePath, passedProps, runtimeProps, eventCallbacks, slots } = args
  const { parentScopeAttr, parentScopeMatcher, parentBindings, fallthroughLayers } = args
  const { forwardedInstanceAttr } = args
  const childId = ctx.getIdentity(childFilePath)
  const { analyzed: childAnalyzed, sfc: childSfc } = ctx.loadAndParseSfc(childFilePath)
  const childInstanceId = isComponentInteractiveStaticCheck(childAnalyzed, childSfc)
    ? ctx.nextInstanceId(childId.kebabName)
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
  })

  if (childCompiled.hasInteraction) {
    const finalInstanceId = childInstanceId ?? ctx.nextInstanceId(childId.kebabName)
    parentBindings.childInits.push({
      componentKebab: childId.kebabName,
      componentPascal: childId.pascalName,
      instanceId: finalInstanceId,
      runtimeProps: runtimeProps.filter((p) => childCompiled.runtimePropNames.has(p.key)),
      eventCallbacks,
    })
    let outHtml = childCompiled.html
    if (!childInstanceId) {
      outHtml = `<div data-c="${finalInstanceId}" style="display: contents">${outHtml}</div>`
    }
    if (forwardedInstanceAttr && childInstanceId) {
      return `<div data-c="${forwardedInstanceAttr}" style="display: contents">${outHtml}</div>`
    }
    return outHtml
  }
  return childCompiled.html
}

interface InternalCompileResult {
  html: string
  css: string
  js: string
  hasInteraction: boolean
  usedNpmPackages: string[]
  runtimePropNames: Set<string>
  pageMeta?: PageMeta
}

async function compileComponentInternal(args: InternalCompileArgs): Promise<InternalCompileResult> {
  const rendered = await renderComponentStage(args)
  const { ctx, filePath, isRoot } = args
  const hasInteraction = computeHasInteraction(rendered.analyzed, rendered.bindings)
  const runtimePropNames = ctx.withRuntime(() =>
    collectRuntimePropNames(rendered.sfc, rendered.analyzed, rendered.bindings),
  )

  let js = ''
  let usedNpmPackages: string[] = []

  if (hasInteraction) {
    const cached = !isRoot ? ctx.getCompiledComponent(filePath) : undefined
    if (cached && cached.js) {
      js = cached.js
      usedNpmPackages = cached.usedNpmPackages
    } else {
      const compJsFile = isRoot
        ? 'assets/js/pages/index.js'
        : `assets/js/components/${rendered.identity.kebabName}.js`
      const compLocalMap = ctx.resolveLocalBrowserImports(rendered.analyzed, filePath, compJsFile)
      const jsRes = ctx.withRuntime(() =>
        generateComponentJs({
          sfc: rendered.sfc,
          analyzed: rendered.analyzed,
          bindings: rendered.bindings,
          staticScope: rendered.staticScope,
          isRoot,
          componentPascalName: rendered.identity.pascalName,
          scopeAttr: rendered.scopeAttr,
          scopeMatcher: rendered.scopeMatcher,
          runtimePropNames,
          jsFileName: compJsFile,
          localModuleImportMap: compLocalMap,
        }),
      )
      js = jsRes.code
      usedNpmPackages = jsRes.usedNpmPackages
      for (const pkg of usedNpmPackages) ctx.npmImports.add(pkg)
      if (!isRoot && js.trim() && !ctx.componentScripts.has(rendered.identity.kebabName)) {
        ctx.componentScripts.set(rendered.identity.kebabName, {
          fileName: compJsFile,
          code: js,
        })
      }
      if (!isRoot) {
        ctx.setCompiledComponent(filePath, {
          identity: rendered.identity,
          hasInteraction,
          js,
          css: rendered.css,
          usedNpmPackages,
          runtimePropNames,
          emitEventNames: rendered.analyzed.emitEvents,
        })
      }
    }
  }

  return {
    html: rendered.html,
    css: rendered.css,
    js,
    hasInteraction,
    usedNpmPackages,
    runtimePropNames,
    pageMeta: rendered.pageMeta,
  }
}
