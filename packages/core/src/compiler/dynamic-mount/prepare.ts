import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import { attachOwnerStackToDiagnostic } from '../../diagnostics/owner-stack.js'
import { NODE_TYPES, type ParsedSfc, type TemplateElementNode } from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { extractFreeIdentifiers } from '../../utils/ast.js'
import { evaluateStaticExpression } from '../../utils/expr.js'
import { toCamelCase } from '../../utils/html.js'
import type { CompilePageContext, RenderComponentOptions } from '../context.js'
import type { InternalCompileArgs, InternalCompileResult } from '../variants/binding-types.js'
import { throwDynamicBlockComponentError } from '../inline/stateless-check.js'
import { checkDynamicStatefulMountable, type DynamicMountWalkInfo } from './check.js'
import { partitionDynamicMountProps } from './partition.js'
import {
  attachDynamicMountSpec,
  type DynamicMountCompileInput,
  type DynamicMountCompileOutput,
  type DynamicMountPropSpec,
  type DynamicMountSpec,
} from './types.js'

export async function prepareDynamicMountElement(params: {
  el: TemplateElementNode
  childFilePath: string
  childSfc: ParsedSfc
  childAnalyzed: AnalyzedScript
  blockKind: 'v-if' | 'v-for'
  walkCtx: DynamicMountWalkInfo
}): Promise<TemplateElementNode[]> {
  const { el, childFilePath, childSfc, childAnalyzed, blockKind, walkCtx } = params
  const fail = (reason: string): never =>
    throwDynamicBlockComponentError({
      tag: el.tag,
      blockKind,
      reason,
      file: walkCtx.sfc.filePath,
      line: el.loc.start.line,
      column: el.loc.start.column,
    })

  if (!walkCtx.opts.compileDynamicMountChild) {
    return fail('dynamic stateful component mounting requires a page compiler context')
  }

  const check = checkDynamicStatefulMountable(el, childSfc, childAnalyzed, childFilePath, walkCtx)
  if (!check.ok) return fail(check.reason)

  const partitioned = partitionDynamicMountProps(el, childAnalyzed, walkCtx)
  const compiled = await walkCtx.opts.compileDynamicMountChild({
    childFilePath,
    passedProps: partitioned.staticPassedProps,
    reactivePropKeys: partitioned.reactivePropKeys,
    slots: check.staticSlots ?? new Map(),
    parentScopeAttr: walkCtx.opts.scopeAttr,
    parentScopeMatcher: walkCtx.opts.scopeMatcher,
  })

  const filteredRuntimeProps: DynamicMountPropSpec[] = []
  for (const rp of partitioned.runtimeProps) {
    if (!compiled.runtimePropNames.has(rp.key)) continue
    filteredRuntimeProps.push({
      ...rp,
      isChildReactive: rp.isDynamic && compiled.reactiveRuntimePropNames.has(rp.key),
    })
  }

  const syntheticEl: TemplateElementNode = {
    type: NODE_TYPES.ELEMENT,
    tag: check.rootTag,
    tagType: 0,
    props: [
      ...partitioned.controlDirectives,
      ...(partitioned.keyProp ? [partitioned.keyProp] : []),
    ],
    children: [],
    isSelfClosing: false,
    loc: el.loc,
  }

  const spec: DynamicMountSpec = {
    childFilePath,
    componentKebab: compiled.componentKebab,
    componentPascal: compiled.componentPascal,
    mountExportName: `mount${compiled.componentPascal}`,
    runtimeProps: filteredRuntimeProps,
    eventCallbacks: partitioned.eventCallbacks,
    staticPassedProps: partitioned.staticPassedProps,
    reactivePropKeys: partitioned.reactivePropKeys,
    ...(check.staticSlots ? { staticSlots: check.staticSlots } : {}),
    ...(compiled.needsRootPrefix ? { needsRootPrefix: true } : {}),
    fallthroughProps: partitioned.fallthroughProps,
    parentScopeAttr: walkCtx.opts.scopeAttr,
    parentScopeMatcher: walkCtx.opts.scopeMatcher,
  }
  attachDynamicMountSpec(syntheticEl, spec)
  return [syntheticEl]
}

export async function renderDynamicMountPrerender(
  spec: DynamicMountSpec,
  scope: Record<string, unknown>,
  opts: RenderComponentOptions,
): Promise<string> {
  if (!opts.prerenderDynamicMountChild) {
    throw new Error(`Missing prerenderDynamicMountChild for ${spec.childFilePath}`)
  }
  const passedProps: Record<string, unknown> = { ...spec.staticPassedProps }
  opts.pageCtx.withRuntime(() => {
    for (const rp of spec.runtimeProps) {
      if (!rp.isDynamic) {
        if (rp.staticValue !== undefined) passedProps[rp.key] = rp.staticValue
        continue
      }
      passedProps[rp.key] = evaluateStaticExpression(rp.rawExpr, scope, '<prerender>')
    }
  })
  return opts.prerenderDynamicMountChild({
    childFilePath: spec.childFilePath,
    passedProps,
    reactivePropKeys: spec.reactivePropKeys,
    slots: spec.staticSlots ?? new Map(),
    parentScopeAttr: spec.parentScopeAttr,
    parentScopeMatcher: spec.parentScopeMatcher,
  })
}

export function collectUndefinedReactivePropConstNames(
  analyzed: AnalyzedScript,
  scope: Record<string, unknown>,
  reactivePropKeys?: ReadonlySet<string>,
): Set<string> | undefined {
  if (!reactivePropKeys || reactivePropKeys.size === 0 || analyzed.staticConsts.length === 0) {
    return undefined
  }
  const tracked = new Set<string>()
  for (const prop of analyzed.props) {
    if (
      (reactivePropKeys.has(prop.propName) ||
        reactivePropKeys.has(toCamelCase(prop.propName)) ||
        reactivePropKeys.has(prop.localName)) &&
      scope[prop.localName] === undefined
    ) {
      tracked.add(prop.localName)
    }
  }
  if (tracked.size === 0) return undefined
  const skip = new Set<string>()
  for (const sc of analyzed.staticConsts) {
    for (const id of extractFreeIdentifiers(sc.initExpr)) {
      if (tracked.has(id)) {
        skip.add(sc.name)
        tracked.add(sc.name)
        break
      }
    }
  }
  return skip.size > 0 ? skip : undefined
}

export async function runDynamicMountChildCompile(
  ctx: CompilePageContext,
  args: DynamicMountCompileInput,
  compileInternal: (args: InternalCompileArgs) => Promise<InternalCompileResult>,
): Promise<DynamicMountCompileOutput> {
  const childId = ctx.getIdentity(args.childFilePath)
  ctx.pushOwnerFrame({ file: args.childFilePath, componentName: childId.pascalName })
  try {
    const compiled = await compileInternal({
      ctx,
      filePath: args.childFilePath,
      passedProps: args.passedProps,
      slots: args.slots,
      parentScopeAttr: args.parentScopeAttr,
      parentScopeMatcher: args.parentScopeMatcher,
      isRoot: false,
      reactivePropKeys: args.reactivePropKeys,
      emitMountFactory: true,
    })
    return {
      componentKebab: compiled.scriptKebab || childId.kebabName,
      componentPascal: childId.pascalName,
      runtimePropNames: compiled.runtimePropNames,
      reactiveRuntimePropNames: compiled.reactiveRuntimePropNames,
      ...(compiled.needsRootPrefix ? { needsRootPrefix: true } : {}),
    }
  } catch (err) {
    if (err instanceof VueStaticCompileError) {
      const withStack = attachOwnerStackToDiagnostic(err.diagnostic, ctx.ownerStack)
      if (withStack !== err.diagnostic) throw new VueStaticCompileError(withStack)
    }
    throw err
  } finally {
    ctx.popOwnerFrame()
  }
}

export async function runDynamicMountChildPrerender(
  ctx: CompilePageContext,
  args: DynamicMountCompileInput,
  renderStage: (args: InternalCompileArgs) => Promise<{ html: string }>,
): Promise<string> {
  const childId = ctx.getIdentity(args.childFilePath)
  ctx.pushOwnerFrame({ file: args.childFilePath, componentName: childId.pascalName })
  try {
    const rendered = await renderStage({
      ctx,
      filePath: args.childFilePath,
      passedProps: args.passedProps,
      slots: args.slots,
      parentScopeAttr: args.parentScopeAttr,
      parentScopeMatcher: args.parentScopeMatcher,
      isRoot: false,
      reactivePropKeys: args.reactivePropKeys,
    })
    return rendered.html
  } catch (err) {
    if (err instanceof VueStaticCompileError) {
      const withStack = attachOwnerStackToDiagnostic(err.diagnostic, ctx.ownerStack)
      if (withStack !== err.diagnostic) throw new VueStaticCompileError(withStack)
    }
    throw err
  } finally {
    ctx.popOwnerFrame()
  }
}
