import type { AnalyzedScript } from '../../sfc/analyze-script.js'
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
  runtimeProps: readonly { key: string; expr: string; isDynamic?: boolean }[],
  childRuntimePropNames: ReadonlySet<string>,
  childReactivePropNames: ReadonlySet<string>,
): Array<{ key: string; expr: string; isDynamic?: boolean }> {
  const out: Array<{ key: string; expr: string; isDynamic?: boolean }> = []
  for (const rp of runtimeProps) {
    if (!childRuntimePropNames.has(rp.key)) continue
    out.push({
      key: rp.key,
      expr: rp.expr,
      ...(rp.isDynamic && childReactivePropNames.has(rp.key) ? { isDynamic: true } : {}),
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
  runtimeProps: readonly { key: string; expr: string; isDynamic?: boolean; line?: number }[]
  eventCallbacks: ChildEventCallback[]
  forwardedInstanceAttr?: string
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
    const cleanHtml = childCompiled.html.replace(` data-c="${childInstanceId}"`, '')
    if (forwardedInstanceAttr) {
      return `<div data-c="${forwardedInstanceAttr}" style="display: contents">${cleanHtml}</div>`
    }
    return cleanHtml
  }
  return childCompiled.html
}

export function reportStaticChildDynamicPropWarnings(
  ctx: CompilePageContext,
  runtimeProps: readonly { key: string; expr: string; isDynamic?: boolean; line?: number }[],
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
 * Pure-JS 8-char FNV-1a hash (browser-safe, zero node:crypto dependency).
 * Used to disambiguate component script variants when static `v-if` pruning produces
 * different runtime JS for the same `.vue` component file (DF-02).
 */
export function hashCodeShort(input: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= ch + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0').slice(0, 4)
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0').slice(0, 4)
  return `${part1}${part2}`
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
    const childPath = ctx.resolver.resolveImport(imp.specifier, filePath)
    if (childPath && isComponentInteractiveRecursive(ctx, childPath, visited)) {
      return true
    }
  }
  return false
}

/**
 * Register a component script under `assets/js/components/<kebab>.js`.
 * If the exact same code is already registered under `<kebab>`, reuse `<kebab>` (no hash).
 * If different code was already registered for `<kebab>` (e.g. different static `v-if` branch),
 * allocate a deterministic content-hashed variant `<kebab>-<hash>` so variants never collide (DF-02).
 */
export function registerComponentScriptVariant(
  ctx: CompilePageContext,
  baseKebab: string,
  code: string,
  sourceFile?: string,
): { scriptKebab: string; fileName: string } {
  const existing = ctx.componentScripts.get(baseKebab)
  if (!existing) {
    const fileName = `assets/js/components/${baseKebab}.js`
    ctx.componentScripts.set(baseKebab, { fileName, code, ...(sourceFile ? { sourceFile } : {}) })
    return { scriptKebab: baseKebab, fileName }
  }
  if (existing.code === code) {
    return { scriptKebab: baseKebab, fileName: existing.fileName }
  }

  const variantKebab = `${baseKebab}-${hashCodeShort(code)}`
  const existingVariant = ctx.componentScripts.get(variantKebab)
  if (existingVariant) {
    return { scriptKebab: variantKebab, fileName: existingVariant.fileName }
  }
  const fileName = `assets/js/components/${variantKebab}.js`
  ctx.componentScripts.set(variantKebab, {
    fileName,
    code,
    baseFileName: `assets/js/components/${baseKebab}.js`,
    ...(sourceFile ? { sourceFile } : {}),
  })
  return { scriptKebab: variantKebab, fileName }
}
