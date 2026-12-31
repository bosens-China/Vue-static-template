import { attachOwnerStackToDiagnostic, recordOwnerChain } from '../../diagnostics/owner-stack.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { CompiledHydrateStrategy } from '../../sfc/async-component/index.js'
import { VueStaticCompileError, type OwnerStackFrame } from '../../types.js'
import { toCamelCase } from '../../utils/html.js'
import type { CompilePageContext, ComponentRenderBindings, SlotEntry } from '../context.js'
import { isComponentInteractiveStaticCheck } from '../render-helpers.js'
import type { ChildEventCallback, InternalCompileResult } from './binding-types.js'

export function createLayoutDefaultSlots(
  rawHtml: string,
  page: {
    staticScope: Record<string, unknown>
    scopeAttr: string | null
    scopeMatcher: SlotEntry['parentScopeMatcher']
    identity: { kebabName: string }
    analyzed: SlotEntry['parentAnalyzed']
    bindings: ComponentRenderBindings
    sfc: SlotEntry['parentSfc']
  },
): Map<string, SlotEntry> {
  return new Map<string, SlotEntry>([
    [
      'default',
      {
        propsParam: null,
        nodes: [],
        rawHtml,
        parentScope: page.staticScope,
        parentScopeAttr: page.scopeAttr,
        parentScopeMatcher: page.scopeMatcher,
        parentComponentPrefix: page.identity.kebabName,
        parentIsRoot: true,
        parentReactiveVars: page.analyzed.reactiveVarNames,
        parentBindings: page.bindings,
        parentSfc: page.sfc,
        parentAnalyzed: page.analyzed,
        parentSlots: new Map(),
      },
    ],
  ])
}

export function collectDynamicPropKeys(
  runtimeProps: readonly { key: string; expr: string; isDynamic?: boolean }[],
): Set<string> {
  const keys = new Set<string>()
  for (const rp of runtimeProps) {
    if (rp.isDynamic) keys.add(rp.key)
  }
  return keys
}

export function collectReactiveRuntimePropNames(
  analyzed: AnalyzedScript,
  runtimePropNames: ReadonlySet<string>,
): Set<string> {
  const out = new Set<string>()
  for (const model of analyzed.models.values()) {
    out.add(model.propName)
    out.add(toCamelCase(model.propName))
  }
  if (analyzed.reactivePropNames.size === 0) return out
  for (const prop of analyzed.props) {
    if (analyzed.reactivePropNames.has(prop.localName) && runtimePropNames.has(prop.localName)) {
      out.add(prop.localName)
      out.add(prop.propName)
      out.add(toCamelCase(prop.propName))
    }
  }
  return out
}

export function filterChildInitRuntimeProps(
  runtimeProps: readonly { key: string; expr: string; isDynamic?: boolean; liftAsI18n?: boolean }[],
  childRuntimePropNames: ReadonlySet<string>,
  childReactivePropNames: ReadonlySet<string>,
): Array<{ key: string; expr: string; isDynamic?: boolean; liftAsI18n?: boolean }> {
  const out: Array<{ key: string; expr: string; isDynamic?: boolean; liftAsI18n?: boolean }> = []
  for (const rp of runtimeProps) {
    if (!childRuntimePropNames.has(rp.key)) continue
    out.push({
      key: rp.key,
      expr: rp.expr,
      ...(rp.isDynamic && childReactivePropNames.has(rp.key) ? { isDynamic: true } : {}),
      ...(rp.liftAsI18n ? { liftAsI18n: true } : {}),
    })
  }
  return out
}

export function finalizeChildCompiledOutput(params: {
  ctx: CompilePageContext
  childCompiled: InternalCompileResult
  childId: { kebabName: string; pascalName: string }
  childInstanceId: string | undefined
  parentBindings: ComponentRenderBindings
  parentComponentPrefix?: string
  parentFilePath?: string
  childFilePath: string
  runtimeProps: readonly {
    key: string
    expr: string
    isDynamic?: boolean
    liftAsI18n?: boolean
    line?: number
  }[]
  eventCallbacks: ChildEventCallback[]
  forwardedInstanceAttr?: string
  hydrateStrategy?: CompiledHydrateStrategy
  nextScoped: (bindings: ComponentRenderBindings, prefix: string) => number
}): string {
  const {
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
    hydrateStrategy,
    nextScoped,
  } = params

  if (childCompiled.hasInteraction) {
    const finalInstanceId =
      childInstanceId ??
      nextChildInstanceId(parentBindings, childId.kebabName, nextScoped, parentComponentPrefix)
    parentBindings.childInits.push({
      componentKebab: childCompiled.scriptKebab || childId.kebabName,
      componentPascal: childId.pascalName,
      instanceId: finalInstanceId,
      runtimeProps: filterChildInitRuntimeProps(
        runtimeProps,
        childCompiled.runtimePropNames,
        childCompiled.reactiveRuntimePropNames,
      ),
      eventCallbacks,
      ...(childCompiled.needsRootPrefix ? { needsRootPrefix: true } : {}),
      ...(childCompiled.needsLocale ? { needsLocale: true } : {}),
      ...(childCompiled.liftedI18nProps?.length
        ? { liftedI18nProps: childCompiled.liftedI18nProps }
        : {}),
      ...(hydrateStrategy
        ? { hydrateStrategy }
        : {
            needsOwnerScope: childCompiled.needsOwnerScope,
            returnsStop: childCompiled.returnsStop,
          }),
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

  reportStaticChildDynamicPropWarnings(
    ctx,
    runtimeProps,
    childId.pascalName,
    parentFilePath ?? childFilePath,
  )
  if (childInstanceId) {
    const wrapperPrefix = `<div data-c="${childInstanceId}" style="display: contents">`
    const wrapperSuffix = '</div>'
    const cleanHtml =
      childCompiled.html.startsWith(wrapperPrefix) && childCompiled.html.endsWith(wrapperSuffix)
        ? childCompiled.html.slice(wrapperPrefix.length, -wrapperSuffix.length)
        : childCompiled.html.replace(` data-c="${childInstanceId}"`, '')
    if (forwardedInstanceAttr) {
      return `<div data-c="${forwardedInstanceAttr}" style="display: contents">${cleanHtml}</div>`
    }
    return cleanHtml
  }
  return childCompiled.html
}

export function reportStaticChildDynamicPropWarnings(
  ctx: CompilePageContext,
  runtimeProps: readonly {
    key: string
    expr: string
    isDynamic?: boolean
    liftAsI18n?: boolean
    line?: number
  }[],
  childPascalName: string,
  parentFile: string,
): void {
  for (const rp of runtimeProps) {
    if (!rp.isDynamic) continue
    ctx.addWarning({
      code: 'STATIC_CHILD_DYNAMIC_PROP',
      file: parentFile,
      line: rp.line,
      message: `Passing reactive prop \`:${rp.key}="${rp.expr}"\` to pure static (0 B JS) component \`${childPascalName}\`. Initial value is rendered into static HTML, but it will not update reactively at runtime.`,
    })
  }
}

export function nextChildInstanceId(
  parentBindings: ComponentRenderBindings,
  kebabName: string,
  nextScoped: (bindings: ComponentRenderBindings, prefix: string) => number,
  parentComponentPrefix?: string,
): string {
  const n = nextScoped(parentBindings, `c:${kebabName}`)
  return parentComponentPrefix ? `${parentComponentPrefix}--${kebabName}-${n}` : `${kebabName}-${n}`
}

/**
 * Recursively check whether a component or any of its imported child components
 * contains static interactive indicators (refs, events, composables, etc.).
 * Prevents inverted `data-c` wrapper nesting when a wrapper component has no direct
 * script/events of its own but wraps an interactive child (DF-10).
 */
export function isComponentInteractiveRecursive(
  ctx: CompilePageContext,
  filePath: string,
  visited = new Set<string>(),
): boolean {
  if (visited.has(filePath)) return false
  visited.add(filePath)

  const { analyzed, sfc } = ctx.loadAndParseSfc(filePath)
  if (isComponentInteractiveStaticCheck(analyzed, sfc)) {
    return true
  }

  if (!ctx.resolver || analyzed.componentImports.size === 0) {
    return false
  }

  for (const imp of analyzed.componentImports.values()) {
    const childPath = imp.resolvedPath ?? ctx.resolver.resolveImport(imp.specifier, filePath)
    if (!childPath) continue
    const alreadyTop = ctx.ownerStack[ctx.ownerStack.length - 1]?.file === childPath
    if (!alreadyTop) {
      ctx.pushOwnerFrame({ file: childPath, componentName: ctx.getIdentity(childPath).pascalName })
    }
    try {
      if (isComponentInteractiveRecursive(ctx, childPath, visited)) return true
    } catch (err) {
      if (err instanceof VueStaticCompileError) {
        const withStack = attachOwnerStackToDiagnostic(err.diagnostic, ctx.ownerStack)
        if (withStack !== err.diagnostic) throw new VueStaticCompileError(withStack)
      }
      throw err
    } finally {
      if (!alreadyTop) ctx.popOwnerFrame()
    }
  }
  return false
}

/**
 * Register a component script under `assets/js/components/<kebab>.js`.
 * If the exact same code is already registered under `<kebab>` or an existing variant,
 * reuse it. If different code was already registered for `<kebab>` (e.g. different static
 * `v-if` branch), allocate a readable sequential variant `<kebab>-2`, `<kebab>-3`, ... (DF-02).
 */
export function registerComponentScriptVariant(
  ctx: CompilePageContext,
  baseKebab: string,
  code: string,
  sourceFile?: string,
  ownerChain?: readonly OwnerStackFrame[],
): { scriptKebab: string; fileName: string } {
  const chains =
    ownerChain && ownerChain.length > 0 ? recordOwnerChain(undefined, ownerChain) : undefined
  const existing = ctx.componentScripts.get(baseKebab)
  if (!existing) {
    const fileName = `assets/js/components/${baseKebab}.js`
    ctx.componentScripts.set(baseKebab, {
      fileName,
      code,
      baseFileName: fileName,
      ...(sourceFile ? { sourceFile } : {}),
      ...(chains ? { ownerChains: chains } : {}),
    })
    return { scriptKebab: baseKebab, fileName }
  }
  if (existing.code === code) {
    if (ownerChain && ownerChain.length > 0) {
      existing.ownerChains = recordOwnerChain(existing.ownerChains, ownerChain)
    }
    return { scriptKebab: baseKebab, fileName: existing.fileName }
  }

  let suffix = 2
  while (true) {
    const variantKebab = `${baseKebab}-${suffix}`
    const existingVariant = ctx.componentScripts.get(variantKebab)
    if (!existingVariant) {
      const fileName = `assets/js/components/${variantKebab}.js`
      ctx.componentScripts.set(variantKebab, {
        fileName,
        code,
        baseFileName: `assets/js/components/${baseKebab}.js`,
        ...(sourceFile ? { sourceFile } : {}),
        ...(chains ? { ownerChains: chains } : {}),
      })
      return { scriptKebab: variantKebab, fileName }
    }
    if (existingVariant.code === code) {
      if (ownerChain && ownerChain.length > 0) {
        existingVariant.ownerChains = recordOwnerChain(existingVariant.ownerChains, ownerChain)
      }
      return { scriptKebab: variantKebab, fileName: existingVariant.fileName }
    }
    suffix++
  }
}
