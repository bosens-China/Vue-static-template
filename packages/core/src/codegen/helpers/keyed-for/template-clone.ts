import type { TemplateElementNode } from '../../../sfc/parse.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { emitFineGrainedAttrsAndDirectives } from '../dynamic-if/subtree-attrs.js'
import type { SubtreeEmitState } from '../dynamic-if/subtree-emit.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import { emitDynamicElementPropsAndDirectives } from '../listeners.js'
import {
  TEMPLATE_CLONE_MIN_ELEMENTS,
  buildSkeletonPlan,
  canUseTemplateClone,
  type DynamicTextPlan,
  type ElementPlan,
} from './template-skeleton.js'

export { TEMPLATE_CLONE_MIN_ELEMENTS, canUseTemplateClone }

function getOrCreateCloneFactory(
  html: string,
  moduleAllocator: IdentifierAllocator,
  hoistedHelpers: string[],
  templateCache?: Map<string, string>,
): string {
  const cached = templateCache?.get(html)
  if (cached) return cached
  const tplVar = moduleAllocator.allocateNumbered('__tpl')
  const cloneFn = moduleAllocator.allocateNumbered('__clone')
  hoistedHelpers.push(
    [
      `let ${tplVar}`,
      `function ${cloneFn}() {`,
      `  if (!${tplVar}) {`,
      `    ${tplVar} = document.createElement('template')`,
      `    ${tplVar}.innerHTML = ${JSON.stringify(html)}`,
      `  }`,
      `  return ${tplVar}.content.firstElementChild.cloneNode(true)`,
      `}`,
    ].join('\n'),
  )
  templateCache?.set(html, cloneFn)
  return cloneFn
}

function buildChildStep(
  parentExpr: string,
  childIndex: number,
  prev: { index: number; varName: string } | null,
): string {
  if (childIndex === 0) return `${parentExpr}.firstChild`
  if (prev && prev.index === childIndex - 1) return `${prev.varName}.nextSibling`
  return `${parentExpr}.childNodes[${childIndex}]`
}

interface PlanTreeHooks {
  alloc: IdentifierAllocator
  onElement: (
    node: ElementPlan,
    varName: string,
    createExpr: string,
    adoptExpr: string,
  ) => () => void
  onText: (node: DynamicTextPlan, createExpr: string, parentAdoptExpr: string) => string | null
  onRootDone: (rootVar: string) => void
}

function emitPlanTree(rootPlan: ElementPlan, cloneFn: string, hooks: PlanTreeHooks): void {
  const walk = (
    node: ElementPlan,
    createExpr: string,
    adoptExpr: string,
    isRoot: boolean,
  ): string | null => {
    const needsVar =
      isRoot || node.hasOwnDirectives || node.pureTextRun !== null || node.children.length >= 2
    if (!needsVar && node.children.length === 1) {
      const only = node.children[0]!
      const step = buildChildStep(createExpr, only.childNodeIndex, null)
      if (only.kind === 'text') hooks.onText(only, step, adoptExpr)
      else walk(only, step, `${adoptExpr}?.children?.[${only.childElementIndex}]`, false)
      return null
    }
    const varName = hooks.alloc.allocateNumbered('el')
    const finishEl = hooks.onElement(node, varName, createExpr, adoptExpr)
    let prev: { index: number; varName: string } | null = null
    for (const child of node.children) {
      const step = buildChildStep(varName, child.childNodeIndex, prev)
      if (child.kind === 'text') {
        const tVar = hooks.onText(child, step, varName)
        prev = tVar ? { index: child.childNodeIndex, varName: tVar } : null
      } else {
        const cVar = walk(child, step, `${varName}?.children?.[${child.childElementIndex}]`, false)
        prev = cVar ? { index: child.childNodeIndex, varName: cVar } : null
      }
    }
    finishEl()
    if (isRoot) hooks.onRootDone(varName)
    return varName
  }
  walk(rootPlan, `${cloneFn}()`, '__existing[0]', true)
}

export function tryEmitTemplateClonedKeyedRow(params: {
  rootEl: TemplateElementNode
  locals: ReadonlySet<string>
  state: SubtreeEmitState
  indent: string
  topRootsOut: string[]
  moduleAllocator: IdentifierAllocator
  hoistedHelpers?: string[]
  templateCache?: Map<string, string>
}): boolean {
  const { rootEl, locals, state, indent, topRootsOut, moduleAllocator, hoistedHelpers } = params
  if (!hoistedHelpers || !canUseTemplateClone(rootEl)) return false
  const trackRefs = Boolean(state.ctx.analyzed.useSignalRuntime && state.templateRefSyncs)
  const { html, plan } = buildSkeletonPlan(
    rootEl,
    true,
    state.ctx,
    locals,
    (raw, lcs) => state.rwExpr(raw, lcs),
    state.collectDeps,
    trackRefs,
  )
  const cloneFn = getOrCreateCloneFactory(
    html,
    moduleAllocator,
    hoistedHelpers,
    params.templateCache,
  )
  state.allocator.reserve(cloneFn)

  emitPlanTree(plan, cloneFn, {
    alloc: state.allocator,
    onElement(node, varName, createExpr, adoptExpr) {
      state.createLines.push(`${indent}const ${varName} = ${createExpr}`)
      state.adoptLines.push(`${indent}const ${varName} = ${adoptExpr}`)
      const dir = node.hasOwnDirectives
        ? emitFineGrainedAttrsAndDirectives(
            node.el,
            node.tagLower,
            varName,
            locals,
            state,
            indent,
            true,
          )
        : null
      if (node.pureTextRun) {
        state.createLines.push(`${indent}${varName}.textContent = ${node.pureTextRun.exprCode}`)
        if (node.pureTextRun.isDynamic) {
          state.bindings.push({
            code: `{ const __t = ${node.pureTextRun.exprCode}; if (${varName} && ${varName}.textContent !== __t) ${varName}.textContent = __t }`,
            deps: node.pureTextRun.deps,
          })
        }
      }
      return () => {
        if (dir) {
          state.createLines.push(...dir.modelSyncLines, ...dir.listenerLines)
          state.adoptLines.push(...dir.listenerLines)
        }
      }
    },
    onText(textPlan, createExpr, parentAdoptExpr) {
      const textVar = state.allocator.allocateNumbered('t')
      state.createLines.push(
        `${indent}const ${textVar} = ${createExpr}`,
        `${indent}${textVar}.textContent = ${textPlan.run.exprCode}`,
      )
      if (textPlan.run.isDynamic) {
        if (!textPlan.run.hasNonEmptyStaticText) state.canAdopt = false
        else if (state.canAdopt) {
          const base =
            textPlan.prevElementIndex >= 0
              ? `${parentAdoptExpr}?.children?.[${textPlan.prevElementIndex}]?.nextSibling`
              : `${parentAdoptExpr}?.firstChild`
          state.adoptLines.push(
            `${indent}const ${textVar} = ${base}?.nodeType === 3 ? ${base} : null`,
          )
        }
        state.bindings.push({
          code: `{ const __t = ${textPlan.run.exprCode}; if (${textVar} && ${textVar}.textContent !== __t) ${textVar}.textContent = __t }`,
          deps: textPlan.run.deps,
        })
      }
      return textVar
    },
    onRootDone(rootVar) {
      topRootsOut.push(rootVar)
      state.keyedRowSlices?.push(rootVar)
    },
  })
  return true
}

export function tryEmitTemplateClonedUnkeyedRow(params: {
  rootEl: TemplateElementNode
  parentVar: string
  staticSubs: ReadonlyMap<string, unknown>
  locals: ReadonlySet<string>
  ctx: DynamicRenderCodegenContext
  alloc: IdentifierAllocator
  moduleAllocator: IdentifierAllocator
  domHelpers: DomHelperNames
  lines: string[]
  indent: string
  rwExpr: (raw: string, locals?: ReadonlySet<string>, isEvent?: boolean) => string
  hoistedHelpers?: string[]
  templateCache?: Map<string, string>
}): boolean {
  const { rootEl, parentVar, staticSubs, locals, ctx, alloc, moduleAllocator } = params
  const { domHelpers, lines, indent, rwExpr, hoistedHelpers } = params
  if (!hoistedHelpers || !canUseTemplateClone(rootEl)) return false
  const { html, plan } = buildSkeletonPlan(
    rootEl,
    true,
    ctx,
    locals,
    (raw, lcs) => rwExpr(raw, lcs),
    undefined,
    false,
  )
  const cloneFn = getOrCreateCloneFactory(
    html,
    moduleAllocator,
    hoistedHelpers,
    params.templateCache,
  )
  alloc.reserve(cloneFn)

  emitPlanTree(plan, cloneFn, {
    alloc,
    onElement(node, varName, createExpr) {
      lines.push(`${indent}const ${varName} = ${createExpr}`)
      const dir = node.hasOwnDirectives
        ? emitDynamicElementPropsAndDirectives({
            el: node.el,
            tagLower: node.tagLower,
            varName,
            indent,
            filePath: ctx.filePath,
            analyzed: ctx.analyzed,
            computedNames: ctx.computedNames,
            templateRefNames: ctx.templateRefNames,
            staticSubs,
            localVars: locals,
            enclosingForRootRefs: ctx.enclosingForRootRefs,
            refUpdateFnMap: ctx.refUpdateFnMap,
            mutatedRefs: ctx.mutatedRefs,
            domHelpers,
            lines,
            rwExpr,
            skipStaticAttrs: true,
          })
        : null
      if (node.pureTextRun) {
        lines.push(`${indent}${varName}.textContent = ${node.pureTextRun.exprCode}`)
      }
      return () => {
        if (dir) lines.push(...dir.deferredModelSyncLines, ...dir.deferredModelListenerLines)
      }
    },
    onText(textPlan, createExpr) {
      lines.push(`${indent}${createExpr}.textContent = ${textPlan.run.exprCode}`)
      return null
    },
    onRootDone(rootVar) {
      lines.push(`${indent}${parentVar}.appendChild(${rootVar})`)
    },
  })
  return true
}
