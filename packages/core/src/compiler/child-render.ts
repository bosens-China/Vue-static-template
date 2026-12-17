import { VueStaticCompileError } from '../types.js'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../sfc/parse.js'
import { toCamelCase, toPascalCase } from '../utils/html.js'
import {
  bindDestructuredPattern,
  evaluateStaticExpression,
  isDynamicExpression,
  rewriteExpressionForRuntime,
} from '../utils/expr.js'
import {
  buildForEntries,
  buildInitialReactiveScope,
  templateHasInteractiveNodes,
  tryEvaluateInitialExpr,
} from '../utils/initial-eval.js'
import { createRenderBindings, type DynamicIfBranch } from './context.js'
import {
  buildStaticSubstitutions,
  collectPropDerivedNames,
  findDirective,
  type ParsedForExpr,
} from './render-helpers.js'
import type { RenderComponentOptions, SlotEntry } from './static-render.js'

export type NodesRenderer = (
  nodes: TemplateChildNode[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  applyParentScope: boolean,
) => Promise<string>

export async function renderSlotElement(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  renderNodes: NodesRenderer,
): Promise<string> {
  let slotName = 'default'
  const slotProps: Record<string, unknown> = {}

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'name' && prop.value) slotName = prop.value.content
      else slotProps[toCamelCase(prop.name)] = prop.value ? prop.value.content : true
    } else if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'bind') {
      if (!prop.arg) {
        const val = evaluateStaticExpression(
          prop.exp?.content.trim() ?? '{}',
          scope,
          opts.sfc.filePath,
          prop.loc.start.line,
        )
        if (val && typeof val === 'object') Object.assign(slotProps, val)
      } else {
        const expr = prop.exp?.content.trim() || toCamelCase(prop.arg.content)
        slotProps[toCamelCase(prop.arg.content)] = evaluateStaticExpression(
          expr,
          scope,
          opts.sfc.filePath,
          prop.loc.start.line,
        )
      }
    }
  }

  const provided = opts.slots.get(slotName)
  if (!provided) {
    return renderNodes(el.children, scope, opts, localStaticVars, false)
  }

  if (provided.rawHtml !== undefined) {
    return provided.rawHtml
  }

  const slotRenderScope: Record<string, unknown> = { ...provided.parentScope }
  if (provided.propsParam) {
    Object.assign(
      slotRenderScope,
      bindDestructuredPattern(provided.propsParam, slotProps, provided.parentSfc.filePath),
    )
  }

  return renderNodes(
    provided.nodes,
    slotRenderScope,
    {
      ...opts,
      sfc: provided.parentSfc,
      analyzed: provided.parentAnalyzed,
      scopeAttr: provided.parentScopeAttr,
      scopeMatcher: provided.parentScopeMatcher,
      parentScopeAttr: null,
      parentScopeMatcher: null,
      componentPrefix: provided.parentComponentPrefix,
      isRoot: provided.parentIsRoot,
      bindings: provided.parentBindings,
    },
    new Set(),
    false,
  )
}

export async function renderChildComponentTag(
  el: TemplateElementNode,
  specifier: string,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
): Promise<string> {
  if (!opts.pageCtx.resolver) {
    throw new VueStaticCompileError({
      code: 'RESOLVER_REQUIRED',
      message: `组件 \`${el.tag}\`（\`${specifier}\`）需要通过 \`compilePage\` 的 \`resolver\` 解析。`,
      file: opts.sfc.filePath,
      line: el.loc.start.line,
    })
  }

  const childFilePath = opts.pageCtx.resolver.resolveImport(specifier, opts.sfc.filePath)
  if (!childFilePath) {
    throw new VueStaticCompileError({
      code: 'COMPONENT_NOT_FOUND',
      message: `找不到子组件 \`${specifier}\`（在 ${opts.sfc.filePath} 中导入）。`,
      file: opts.sfc.filePath,
      line: el.loc.start.line,
    })
  }

  const passedProps: Record<string, unknown> = {}
  const runtimeProps: Array<{ key: string; expr: string }> = []
  const eventCallbacks: Array<{ callbackName: string; handlerExpr: string }> = []
  const reactiveVars = opts.analyzed.reactiveVarNames
  const computedNames = new Set(opts.analyzed.computeds.keys())
  const templateRefNames = new Set(opts.analyzed.templateRefs.keys())
  const excludedProps = opts.isRoot
    ? undefined
    : new Set([
        ...opts.analyzed.props.map((p) => p.localName),
        ...collectPropDerivedNames(opts.analyzed).propDerivedConsts.keys(),
      ])
  const staticSubs = buildStaticSubstitutions(scope, reactiveVars, excludedProps)

  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      if (prop.name === 'key') continue
      const propKey = toCamelCase(prop.name)
      const val = prop.value ? prop.value.content : true
      passedProps[propKey] = val
      runtimeProps.push({ key: propKey, expr: JSON.stringify(val) })
    } else if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'bind') {
      if (!prop.arg) {
        const obj = evaluateStaticExpression(
          prop.exp?.content.trim() ?? '{}',
          scope,
          opts.sfc.filePath,
          prop.loc.start.line,
        )
        if (obj && typeof obj === 'object') {
          for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
            const camel = toCamelCase(k)
            passedProps[camel] = v
            runtimeProps.push({ key: camel, expr: JSON.stringify(v) })
          }
        }
      } else {
        if (prop.arg.content === 'key') continue
        const propKey = toCamelCase(prop.arg.content)
        const expr = prop.exp?.content.trim() || propKey
        if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
          const val = evaluateStaticExpression(expr, scope, opts.sfc.filePath, prop.loc.start.line)
          passedProps[propKey] = val
          runtimeProps.push({ key: propKey, expr: JSON.stringify(val) })
        } else {
          runtimeProps.push({
            key: propKey,
            expr: rewriteExpressionForRuntime(expr, computedNames, templateRefNames, staticSubs),
          })
        }
      }
    } else if (prop.type === NODE_TYPES.DIRECTIVE && prop.name === 'on' && prop.arg && prop.exp) {
      eventCallbacks.push({
        callbackName: `on${toPascalCase(prop.arg.content)}`,
        handlerExpr: rewriteExpressionForRuntime(
          prop.exp.content.trim(),
          computedNames,
          templateRefNames,
          staticSubs,
        ),
      })
    }
  }

  const slots = collectSlots(el, scope, opts)

  return opts.compileChildComponent({
    childFilePath,
    passedProps,
    runtimeProps,
    eventCallbacks,
    slots,
    parentScopeAttr: opts.scopeAttr,
    parentScopeMatcher: opts.scopeMatcher,
    parentBindings: opts.bindings,
  })
}

function collectSlots(
  el: TemplateElementNode,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
): Map<string, SlotEntry> {
  const slots = new Map<string, SlotEntry>()
  const defaultSlotNodes: TemplateChildNode[] = []
  const tagSlotDir = findDirective(el, 'slot')

  const makeSlot = (propsParam: string | null, nodes: TemplateChildNode[]): SlotEntry => ({
    propsParam,
    nodes,
    parentScope: scope,
    parentScopeAttr: opts.scopeAttr,
    parentScopeMatcher: opts.scopeMatcher,
    parentComponentPrefix: opts.componentPrefix,
    parentIsRoot: opts.isRoot,
    parentReactiveVars: opts.analyzed.reactiveVarNames,
    parentBindings: opts.bindings,
    parentSfc: opts.sfc,
    parentAnalyzed: opts.analyzed,
  })

  if (tagSlotDir) {
    slots.set(
      tagSlotDir.arg?.content ?? 'default',
      makeSlot(tagSlotDir.exp?.content.trim() ?? null, el.children),
    )
    return slots
  }

  for (const child of el.children) {
    if (child.type === NODE_TYPES.ELEMENT && child.tag === 'template') {
      const slotDir = findDirective(child, 'slot')
      if (slotDir) {
        slots.set(
          slotDir.arg?.content ?? 'default',
          makeSlot(slotDir.exp?.content.trim() ?? null, child.children),
        )
        continue
      }
    }
    if (!(child.type === NODE_TYPES.TEXT && !child.content.trim())) {
      defaultSlotNodes.push(child)
    }
  }
  if (defaultSlotNodes.length > 0 && !slots.has('default')) {
    slots.set('default', makeSlot(null, defaultSlotNodes))
  }
  return slots
}

function makeStaticPrerenderOpts(opts: RenderComponentOptions): RenderComponentOptions {
  return {
    ...opts,
    analyzed: { ...opts.analyzed, reactiveVarNames: new Set() },
    bindings: createRenderBindings(),
    instanceAttr: undefined,
  }
}

export async function tryPrerenderDynamicIf(
  branches: DynamicIfBranch[],
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
  localStaticVars: ReadonlySet<string>,
  renderNodes: NodesRenderer,
): Promise<{ ok: boolean; html: string }> {
  const initial = buildInitialReactiveScope(scope, opts.analyzed)
  for (const branch of branches) {
    if (branch.condition !== null) {
      const evaluated = tryEvaluateInitialExpr(
        branch.condition,
        initial,
        opts.analyzed.reactiveVarNames,
        localStaticVars,
      )
      if (!evaluated.ok) return { ok: false, html: '' }
      if (!evaluated.value) continue
    }
    if (templateHasInteractiveNodes(branch.nodes, opts.analyzed)) {
      return { ok: false, html: '' }
    }
    try {
      const html = await renderNodes(
        branch.nodes,
        initial.scope,
        makeStaticPrerenderOpts(opts),
        localStaticVars,
        false,
      )
      return { ok: true, html }
    } catch {
      return { ok: false, html: '' }
    }
  }
  return { ok: true, html: '' }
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
  const initial = buildInitialReactiveScope(scope, opts.analyzed)
  const evaluated = tryEvaluateInitialExpr(
    parsed.sourceExpr,
    initial,
    opts.analyzed.reactiveVarNames,
    localStaticVars,
  )
  if (!evaluated.ok) return { ok: false, html: '' }

  const entries = buildForEntries(evaluated.value)
  if (entries.length === 0) return { ok: true, html: '' }
  if (templateHasInteractiveNodes([strippedEl], opts.analyzed)) {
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
    return { ok: true, html }
  } catch {
    return { ok: false, html: '' }
  }
}
