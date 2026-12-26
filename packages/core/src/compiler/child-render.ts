import { VueStaticCompileError, type OwnerStackFrame } from '../types.js'
import { attachOwnerStackToDiagnostic, withOwnerCallSiteAsync } from '../diagnostics/owner-stack.js'
import type { CompiledHydrateStrategy } from '../sfc/async-component/index.js'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import { toCamelCase } from '../utils/html.js'
import {
  bindDestructuredPattern,
  evaluateStaticExpression,
  isDynamicExpression,
} from '../utils/expr.js'
import {
  buildForEntries,
  getInitialReactiveScope,
  templateHasInteractiveNodes,
  tryEvaluateInitialExpr,
} from '../utils/initial-eval.js'
import { createRenderBindings, type DynamicIfBranch } from './context.js'
import { resolveImportedComponent, type ParsedForExpr } from './render-helpers.js'
import type { RenderComponentOptions } from './static-render.js'
import {
  applySlottedScopesToRawHtml,
  buildEffectiveSlottedScopes,
  collectSlots,
} from './variants/slot-for.js'
import { partitionChildProps } from './fallthrough/partition.js'
import { isComponentInteractiveRecursive } from './variants/component-variants.js'
import { hasDynamicMountNodes, isDynamicMountNode } from './dynamic-mount/types.js'

export type NodesRenderer = (
  nodes: TemplateChildNode[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  applyParentScope: boolean,
) => Promise<string>

function rethrowWithCallSiteStack(err: unknown, stack: readonly OwnerStackFrame[]): never {
  if (err instanceof VueStaticCompileError) {
    const withStack = attachOwnerStackToDiagnostic(err.diagnostic, stack)
    if (withStack !== err.diagnostic) throw new VueStaticCompileError(withStack)
  }
  throw err
}

export function resolveStaticSlotNameDirective(
  prop: TemplateDirectiveNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
): string | null {
  const expr = prop.exp ? prop.exp.content.trim() : 'name'
  if (!expr) return null
  if (isDynamicExpression(expr, opts.analyzed.reactiveVarNames, localStaticVars)) {
    throw new VueStaticCompileError({
      code: 'NO_DYNAMIC_SLOT_NAME',
      message: `Reactive \`<slot :name="${expr}">\` is not supported because slots are resolved at compile time. Use a static expression or render panels with static \`v-for\` and toggle visibility with \`v-show\`.`,
      file: opts.sfc.filePath,
      line: prop.loc.start.line,
      column: prop.loc.start.column,
    })
  }
  const value = evaluateStaticExpression(
    expr,
    scope,
    opts.sfc.filePath,
    prop.loc.start.line,
    prop.loc.start.column,
  )
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

export async function renderSlotElement(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  renderNodes: NodesRenderer,
): Promise<string> {
  const { slotName, slotProps } = opts.pageCtx.withRuntime(() => {
    let resolvedName: string | null = 'default'
    const propsOut: Record<string, unknown> = {}

    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (prop.name === 'name') {
          if (prop.value) resolvedName = prop.value.content
        } else {
          propsOut[toCamelCase(prop.name)] = prop.value ? prop.value.content : true
        }
      } else if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'bind') {
        if (!prop.arg) {
          const val = evaluateStaticExpression(
            prop.exp?.content.trim() ?? '{}',
            scope,
            opts.sfc.filePath,
            prop.loc.start.line,
          )
          if (val && typeof val === 'object') Object.assign(propsOut, val)
        } else if (prop.arg.content === 'name') {
          resolvedName = resolveStaticSlotNameDirective(prop, scope, opts, localStaticVars)
        } else {
          const expr = prop.exp?.content.trim() || toCamelCase(prop.arg.content)
          propsOut[toCamelCase(prop.arg.content)] = evaluateStaticExpression(
            expr,
            scope,
            opts.sfc.filePath,
            prop.loc.start.line,
          )
        }
      }
    }
    return { slotName: resolvedName, slotProps: propsOut }
  })

  const provided = slotName !== null ? opts.slots.get(slotName) : undefined
  const slottedScopes = buildEffectiveSlottedScopes(opts, provided)

  if (!provided) {
    return renderNodes(el.children, scope, { ...opts, slottedScopes }, localStaticVars, false)
  }

  if (provided.rawHtml !== undefined) {
    return applySlottedScopesToRawHtml(provided.rawHtml, slottedScopes)
  }

  const slotRenderScope: Record<string, unknown> = { ...provided.parentScope }
  if (provided.propsParam) {
    const bound = opts.pageCtx.withRuntime(() =>
      bindDestructuredPattern(provided.propsParam!, slotProps, provided.parentSfc.filePath),
    )
    Object.assign(slotRenderScope, bound)
  }

  return withOwnerCallSiteAsync(
    opts.pageCtx.ownerStack,
    opts.sfc.filePath,
    el.loc.start,
    () =>
      renderNodes(
        provided.nodes,
        slotRenderScope,
        {
          ...opts,
          sfc: provided.parentSfc,
          analyzed: provided.parentAnalyzed,
          scopeAttr: provided.parentScopeAttr,
          scopeMatcher: provided.parentScopeMatcher,
          slottedMatcher: provided.parentSlottedMatcher,
          slottedScopes,
          parentScopeAttr: null,
          parentScopeMatcher: null,
          componentPrefix: provided.parentComponentPrefix,
          isRoot: provided.parentIsRoot,
          bindings: provided.parentBindings,
          slots: provided.parentSlots,
          fallthroughLayers: undefined,
        },
        new Set(),
        false,
      ),
    rethrowWithCallSiteStack,
  )
}

export async function renderChildComponentTag(
  el: TemplateElementNode,
  specifier: string,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  inheritParentScope = false,
  forwardedInstanceAttr?: string,
  resolvedPath?: string,
  hydrateStrategy?: CompiledHydrateStrategy,
): Promise<string> {
  if (!opts.pageCtx.resolver) {
    throw new VueStaticCompileError({
      code: 'RESOLVER_REQUIRED',
      message: `Component \`${el.tag}\` (\`${specifier}\`) requires a \`resolver\` option in \`compilePage()\`.`,
      file: opts.sfc.filePath,
      line: el.loc.start.line,
      column: el.loc.start.column,
    })
  }

  return withOwnerCallSiteAsync(
    opts.pageCtx.ownerStack,
    opts.sfc.filePath,
    el.loc.start,
    async () => {
      const childFilePath =
        resolvedPath ?? opts.pageCtx.resolver!.resolveImport(specifier, opts.sfc.filePath)
      if (!childFilePath) {
        throw new VueStaticCompileError({
          code: 'COMPONENT_NOT_FOUND',
          message: `Cannot find child component \`${specifier}\` imported from ${opts.sfc.filePath}.`,
          file: opts.sfc.filePath,
          line: el.loc.start.line,
          column: el.loc.start.column,
        })
      }

      const { analyzed: childAnalyzed } = opts.pageCtx.loadAndParseSfc(childFilePath)
      const childIsInteractive = isComponentInteractiveRecursive(opts.pageCtx, childFilePath)
      const { passedProps, runtimeProps, eventCallbacks, fallthroughLayers } =
        opts.pageCtx.withRuntime(() =>
          partitionChildProps(
            el,
            childAnalyzed,
            scope,
            opts,
            localStaticVars,
            inheritParentScope,
            forwardedInstanceAttr,
            childIsInteractive,
          ),
        )
      const slots = collectSlots(el, scope, opts, localStaticVars)

      return opts.compileChildComponent({
        childFilePath,
        parentFilePath: opts.sfc.filePath,
        parentComponentPrefix: opts.isRoot ? undefined : opts.componentPrefix,
        passedProps,
        runtimeProps,
        eventCallbacks,
        slots,
        parentScopeAttr: opts.scopeAttr,
        parentScopeMatcher: opts.scopeMatcher,
        parentBindings: opts.bindings,
        fallthroughLayers,
        forwardedInstanceAttr: inheritParentScope ? forwardedInstanceAttr : undefined,
        slottedScopes: opts.slottedScopes,
        ...(hydrateStrategy ? { hydrateStrategy } : {}),
      })
    },
    rethrowWithCallSiteStack,
  )
}

function makeStaticPrerenderOpts(opts: RenderComponentOptions): RenderComponentOptions {
  return {
    ...opts,
    analyzed: { ...opts.analyzed, reactiveVarNames: new Set() },
    bindings: createRenderBindings(),
    instanceAttr: undefined,
  }
}

function assertNoComponentsInDynamicBlock(
  nodes: readonly TemplateChildNode[],
  opts: RenderComponentOptions,
  blockKind: 'v-if' | 'v-for',
): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT || isDynamicMountNode(node)) continue
    if (node.tag === 'slot') {
      throw new VueStaticCompileError({
        code: 'NO_COMPONENT_IN_DYNAMIC_BLOCK',
        message: `\`<slot>\` cannot be rendered inside a reactive \`${blockKind}\` block because slots are expanded at compile time. Guard the slot statically with \`v-if="$slots.<name>"\` and toggle visibility with \`v-show\`.`,
        file: opts.sfc.filePath,
        line: node.loc.start.line,
        column: node.loc.start.column,
      })
    }
    if (resolveImportedComponent(node.tag, opts.analyzed)) {
      throw new VueStaticCompileError({
        code: 'NO_COMPONENT_IN_DYNAMIC_BLOCK',
        message: `Imported Vue component \`<${node.tag}>\` cannot be used inside a reactive \`${blockKind}\` block because dynamic DOM blocks only emit native HTML/SVG elements at runtime. Use native HTML elements inside the dynamic \`${blockKind}\`, or render \`<${node.tag}>\` statically and toggle visibility with \`v-show\`.`,
        file: opts.sfc.filePath,
        line: node.loc.start.line,
        column: node.loc.start.column,
      })
    }
    if (node.children.length > 0) {
      assertNoComponentsInDynamicBlock(node.children, opts, blockKind)
    }
  }
}

export async function tryPrerenderDynamicIf(
  branches: DynamicIfBranch[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  renderNodes: NodesRenderer,
): Promise<{ ok: boolean; html: string; branchIndex: number; adoptable?: boolean }> {
  assertNoComponentsInDynamicBlock(
    branches.flatMap((b) => b.nodes),
    opts,
    'v-if',
  )
  const initial = opts.pageCtx.withRuntime(() => getInitialReactiveScope(scope, opts.analyzed))
  for (let bIdx = 0; bIdx < branches.length; bIdx++) {
    const branch = branches[bIdx]!
    if (branch.condition !== null) {
      const evaluated = opts.pageCtx.withRuntime(() =>
        tryEvaluateInitialExpr(
          branch.condition!,
          initial,
          opts.analyzed.reactiveVarNames,
          localStaticVars,
        ),
      )
      if (!evaluated.ok) return { ok: false, html: '', branchIndex: -1 }
      if (!evaluated.value) continue
    }
    const hasDynMount = hasDynamicMountNodes(branch.nodes)
    if (!hasDynMount && templateHasInteractiveNodes(branch.nodes, opts.analyzed)) {
      return { ok: false, html: '', branchIndex: -1 }
    }
    try {
      const html = await renderNodes(
        branch.nodes,
        initial.scope,
        makeStaticPrerenderOpts(opts),
        localStaticVars,
        false,
      )
      return hasDynMount
        ? { ok: false, html, branchIndex: bIdx, adoptable: true }
        : { ok: true, html, branchIndex: bIdx }
    } catch {
      return { ok: false, html: '', branchIndex: -1 }
    }
  }
  return { ok: true, html: '', branchIndex: -1 }
}

export async function tryPrerenderDynamicFor(
  strippedEl: TemplateElementNode,
  parsed: ParsedForExpr,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  renderForEntries: (
    el: TemplateElementNode,
    entries: ReturnType<typeof buildForEntries>,
    parsedFor: ParsedForExpr,
    itemBaseScope: Record<string, unknown>,
    renderOpts: RenderComponentOptions,
    locals: ReadonlySet<string>,
    line?: number,
  ) => Promise<string>,
  line?: number,
): Promise<{ ok: boolean; html: string }> {
  assertNoComponentsInDynamicBlock([strippedEl], opts, 'v-for')
  const { initial, evaluated } = opts.pageCtx.withRuntime(() => {
    const initScope = getInitialReactiveScope(scope, opts.analyzed)
    return {
      initial: initScope,
      evaluated: tryEvaluateInitialExpr(
        parsed.sourceExpr,
        initScope,
        opts.analyzed.reactiveVarNames,
        localStaticVars,
      ),
    }
  })
  if (!evaluated.ok) return { ok: false, html: '' }

  const entries = buildForEntries(evaluated.value)
  if (entries.length === 0) return { ok: true, html: '' }
  const hasDynMount = hasDynamicMountNodes([strippedEl])
  if (!hasDynMount && templateHasInteractiveNodes([strippedEl], opts.analyzed)) {
    return { ok: false, html: '' }
  }

  try {
    const html = await renderForEntries(
      strippedEl,
      entries,
      parsed,
      initial.scope,
      makeStaticPrerenderOpts(opts),
      localStaticVars,
      line,
    )
    return { ok: !hasDynMount, html }
  } catch {
    return { ok: false, html: '' }
  }
}
