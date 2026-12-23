import type { DynamicForBlock } from '../../../compiler/context.js'
import { hasDynamicMountNodes } from '../../../compiler/dynamic-mount/types.js'
import { extractRootRefsFromExpr } from '../../../compiler/fallthrough/model.js'
import { buildStaticSubstitutions } from '../../../compiler/render-helpers.js'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../../../sfc/parse.js'
import { extractFreeIdentifiers } from '../../../utils/ast.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import { buildComputedRefDeps } from '../../ref-deps.js'
import { rewriteTemplateExpr } from '../../signal-codegen.js'
import { buildForLocalVars } from '../dynamic-for.js'
import { emitSubtreeNodes, type SubtreeEmitState } from '../dynamic-if/subtree-emit.js'
import type { DomHelperNames, IdentifierAllocator } from '../hygiene/index.js'
import {
  buildDynamicTemplateRefQuerySyncLines,
  collectMatchingDynamicTemplateRefs,
} from '../template-ref/index.js'
import { tryEmitTemplateClonedKeyedRow } from './template-clone.js'

const EMPTY_SET: ReadonlySet<string> = new Set()
const SIMPLE_IDENT_RE = /^[A-Za-z_$][\w$]*$/
const EDITABLE_TAGS = new Set(['input', 'textarea', 'select'])

export function extractKeyDirectiveExpr(el: TemplateElementNode): string | null {
  for (const prop of el.props) {
    if (
      prop.type === NODE_TYPES.DIRECTIVE &&
      prop.name === 'bind' &&
      prop.arg?.isStatic &&
      prop.arg.content === 'key'
    ) {
      return prop.exp?.content.trim() || 'key'
    }
  }
  return null
}

/** Every generated row receives its position as the third argument, whatever the source type. */
const POSITION_KEY_EXPR = '__k'

/**
 * Key used to patch rows in place. Unkeyed rows holding stateful children are matched by position,
 * as Vue does, so a list change never recreates the instances that stay.
 */
export function resolveRowKeyExpr(el: TemplateElementNode): string | null {
  return extractKeyDirectiveExpr(el) ?? (hasDynamicMountNodes([el]) ? POSITION_KEY_EXPR : null)
}

export function hasEditableDescendant(nodes: readonly TemplateChildNode[]): boolean {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    if (EDITABLE_TAGS.has(node.tag.toLowerCase())) return true
    const hasContentEditable = node.props.some(
      (p) =>
        (p.type === NODE_TYPES.ATTRIBUTE &&
          p.name.toLowerCase() === 'contenteditable' &&
          p.value?.content !== 'false') ||
        (p.type === NODE_TYPES.DIRECTIVE &&
          p.name === 'bind' &&
          p.arg?.isStatic &&
          p.arg.content.toLowerCase() === 'contenteditable'),
    )
    if (hasContentEditable) return true
    if (node.children.length > 0 && hasEditableDescendant(node.children)) return true
  }
  return false
}

export function buildRowLoopBindings(
  valuePattern: string,
  indexVar: string | null,
  keyVar: string | null,
  localVars: ReadonlySet<string>,
): { declLine: string; assignLine: string; resyncLine: string | null } {
  const isSimpleVal = SIMPLE_IDENT_RE.test(valuePattern)
  const isSimpleIdx = !indexVar || SIMPLE_IDENT_RE.test(indexVar)
  const isSimpleKey = !keyVar || SIMPLE_IDENT_RE.test(keyVar)

  if (isSimpleVal && isSimpleIdx && isSimpleKey) {
    const decls = [`${valuePattern} = __v`]
    const assigns = [`${valuePattern} = __nv`]
    if (indexVar) {
      decls.push(`${indexVar} = __i`)
      assigns.push(`${indexVar} = __ni`)
    }
    if (keyVar) {
      decls.push(`${keyVar} = __k`)
      assigns.push(`${keyVar} = __nk`)
    }
    return {
      declLine: `let ${decls.join(', ')}`,
      assignLine: assigns.join('; '),
      resyncLine: null,
    }
  }

  const patternTuple = [valuePattern, indexVar ?? '', keyVar ?? '']
  while (patternTuple.length > 1 && !patternTuple[patternTuple.length - 1]) {
    patternTuple.pop()
  }
  const lhsTuple = `[${patternTuple.join(', ')}]`
  const rhsInit = `[${['__v', '__i', '__k'].slice(0, patternTuple.length).join(', ')}]`
  const rhsPrev = `[${['__pv', '__pi', '__pk'].slice(0, patternTuple.length).join(', ')}]`
  const rhsNext = `[${['__nv', '__ni', '__nk'].slice(0, patternTuple.length).join(', ')}]`
  return {
    declLine: `let ${[...localVars].join(', ')}; (${lhsTuple} = ${rhsInit})`,
    assignLine: `;(${lhsTuple} = ${rhsNext})`,
    // Destructure inside the row effect so in-place item mutations are tracked.
    resyncLine: `;(${lhsTuple} = ${rhsPrev})`,
  }
}

export interface GeneratedKeyedForBundle {
  stateInitLines: string[]
  fnCode: string
  usesEffect: boolean
  stopCode: string
}

export function generateKeyedForBundle(params: {
  block: DynamicForBlock
  keyRawExpr: string
  fnName: string
  hostElVar: string
  canSkipInitial: boolean
  allocator: IdentifierAllocator
  domHelpers: DomHelperNames
  effectFnName: string
  refUpdateFnMap: ReadonlyMap<string, string>
  ctx: DynamicRenderCodegenContext
  hoistedHelpers?: string[]
  templateCache?: Map<string, string>
}): GeneratedKeyedForBundle {
  const {
    block,
    keyRawExpr,
    fnName,
    hostElVar,
    canSkipInitial,
    allocator,
    domHelpers,
    effectFnName,
    refUpdateFnMap,
    ctx,
    hoistedHelpers,
    templateCache,
  } = params

  const useSignal = ctx.analyzed.useSignalRuntime
  const scopeFnName = ctx.analyzed.hygiene?.reactivityAliases._createScope ?? '_createScope'
  const onDisposeFnName =
    ctx.analyzed.hygiene?.reactivityAliases._onScopeDispose ?? '_onScopeDispose'
  const staticSubs = buildStaticSubstitutions(
    block.staticScope,
    ctx.reactiveVarNames,
    ctx.excludedStaticNames,
  )
  const localVars = buildForLocalVars(EMPTY_SET, block.valueVar, block.indexVar, block.keyVar)
  const blockCtx: DynamicRenderCodegenContext = {
    ...ctx,
    enclosingForRootRefs: extractRootRefsFromExpr(block.sourceExpr, ctx.analyzed),
    slottedScopes: block.slottedScopes,
  }

  const refNames = new Set([...ctx.analyzed.refs.keys(), ...ctx.analyzed.reactivePropNames])
  const computedNames = new Set(ctx.analyzed.computeds.keys())
  const computedRefDeps = buildComputedRefDeps(ctx.analyzed)
  const collectRawDeps = (raw: string, locals: ReadonlySet<string>): Set<string> => {
    const out = new Set<string>()
    for (const id of extractFreeIdentifiers(raw)) {
      if (locals.has(id)) continue
      if (refNames.has(id)) out.add(id)
      else if (computedNames.has(id)) {
        for (const r of computedRefDeps.get(id) ?? []) out.add(r)
      }
    }
    return out
  }

  const stateVar = allocator.allocateNumbered('__forState')
  const stateInitLines = [`const ${stateVar} = { map: new Map(), hydrated: false }`]

  const rowAlloc = allocator.fork(localVars)
  const srcVar = rowAlloc.allocate('__source')
  const entriesVar = rowAlloc.allocate('__entries')
  const topRoots: string[] = []
  const subState: SubtreeEmitState = {
    ctx: blockCtx,
    staticSubs,
    allocator: rowAlloc,
    domHelpers,
    collectDeps: collectRawDeps,
    rwExpr: (raw, locals, isEvt = false) =>
      rewriteTemplateExpr(raw, blockCtx.analyzed, staticSubs, locals, isEvt),
    refUpdateFnMap,
    createLines: [],
    adoptLines: [],
    bindings: [],
    disposables: [],
    canAdopt: true,
    keyedRowSlices: [],
    deferInitialSyncToEffect: useSignal,
  }

  const usedClone =
    !block.inSvg &&
    tryEmitTemplateClonedKeyedRow({
      rootEl: block.templateNode,
      locals: localVars,
      state: subState,
      indent: '    ',
      topRootsOut: topRoots,
      moduleAllocator: allocator,
      hoistedHelpers,
      templateCache,
    })
  if (!usedClone) {
    emitSubtreeNodes(
      [block.templateNode],
      '__roots',
      '__existing',
      localVars,
      subState,
      '    ',
      Boolean(block.inSvg),
      topRoots,
    )
  }

  const { declLine, assignLine, resyncLine } = buildRowLoopBindings(
    block.valueVar,
    block.indexVar,
    block.keyVar,
    localVars,
  )
  const keyExprCode = rewriteTemplateExpr(keyRawExpr, blockCtx.analyzed, staticSubs, localVars)
  const sourceCode = rewriteTemplateExpr(block.sourceExpr, blockCtx.analyzed, staticSubs)
  const skipParam = useSignal && canSkipInitial ? '__skipDom = false' : ''

  const dynamicNodes = Boolean(subState.usesKeyedRowFrag)
  const nodesPropLine = dynamicNodes
    ? `get nodes() { return [${subState.keyedRowSlices!.join(', ')}] }`
    : `nodes: [${topRoots.join(', ')}]`
  const syncLines = subState.bindings.map((b) => `      ${b.code}`)
  const cleanupBody = [
    ...subState.bindings.map((b) => b.cleanupCode).filter((c): c is string => Boolean(c)),
    ...(subState.disposables ?? []),
  ].join('; ')
  let usesEffect = false
  const scopeVar = rowAlloc.allocate('__scope')

  const buildRecordTail = (isHydrate: boolean): string[] => {
    if (useSignal) {
      if (subState.bindings.length === 0) {
        return [
          `    return { ${nodesPropLine}, update(__nv, __ni, __nk) { ${assignLine} }${cleanupBody ? `, stop() { ${cleanupBody} }` : ''} }`,
        ]
      }
      usesEffect = true
      const initRunLines = cleanupBody
        ? [
            `    const ${scopeVar} = ${scopeFnName}()`,
            `    let __stop = ${scopeVar}.run(() => {`,
            `      ${onDisposeFnName}(() => { ${cleanupBody} })`,
            `      return ${effectFnName}(__sync)`,
            `    })`,
          ]
        : [
            `    const ${scopeVar} = ${scopeFnName}()`,
            `    let __stop = ${scopeVar}.run(() => ${effectFnName}(__sync))`,
          ]
      return [
        `    let __pv = __v, __pi = __i, __pk = __k`,
        `    const __sync = () => {\n${[...(resyncLine ? [`      ${resyncLine}`] : []), ...syncLines].join('\n')}\n    }`,
        ...initRunLines,
        `    return {`,
        `      ${nodesPropLine},`,
        `      update(__nv, __ni, __nk) {`,
        `        if (Object(__nv) !== __nv && Object.is(__pv, __nv) && Object.is(__pi, __ni) && Object.is(__pk, __nk)) return`,
        `        __pv = __nv; __pi = __ni; __pk = __nk`,
        ...(resyncLine ? [] : [`        ${assignLine}`]),
        `        __stop?.(); __stop = ${scopeVar}.run(() => ${effectFnName}(__sync))`,
        `      },`,
        `      stop() { ${scopeVar}.stop() },`,
        `    }`,
      ]
    }
    const hasSync = subState.bindings.length > 0
    if (!hasSync) {
      return [
        `    return { ${nodesPropLine}, update(__nv, __ni, __nk) { ${assignLine} }${cleanupBody ? `, stop() { ${cleanupBody} }` : ''} }`,
      ]
    }
    return [
      `    const __sync = () => {\n${syncLines.join('\n')}\n    }`,
      ...(isHydrate ? [] : []),
      `    return {`,
      `      ${nodesPropLine},`,
      `      update(__nv, __ni, __nk) { ${assignLine}; __sync() },`,
      ...(cleanupBody ? [`      stop() { ${cleanupBody} },`] : []),
      `    }`,
    ]
  }

  const canHydrate = !dynamicNodes && subState.canAdopt && topRoots.length > 0
  const createRowLines = [
    `  const __createRow = (__v, __i, __k) => {`,
    `    ${declLine}`,
    ...(dynamicNodes ? [`    const __roots = document.createDocumentFragment()`] : []),
    ...subState.createLines,
    ...buildRecordTail(false),
    `  }`,
  ]

  const hydrateRowLines = canHydrate
    ? [
        `  const __hydrateRow = (__existing, __v, __i, __k) => {`,
        `    ${declLine}`,
        ...subState.adoptLines,
        ...buildRecordTail(true),
        `  }`,
      ]
    : [`  const __hydrateRow = null`]

  const getKeyFn = `  const __getKey = (__v, __i, __k) => { ${declLine}; return ${keyExprCode} }`

  const dynRefs = useSignal
    ? collectMatchingDynamicTemplateRefs([block.templateNode], ctx.analyzed)
    : []
  const refSyncLines = buildDynamicTemplateRefQuerySyncLines(
    dynRefs,
    ctx.queryRoot ?? 'document',
    '  ',
  )

  const lines: string[] = [
    `function ${fnName}(${skipParam}) {`,
    `  if (!${hostElVar}) return`,
    `  const ${srcVar} = ${sourceCode}`,
    `  const ${entriesVar} = typeof ${srcVar} === 'number' ? Array.from({ length: ${srcVar} }, (_, i) => [i + 1, i, i]) : Array.isArray(${srcVar}) ? ${srcVar}.map((v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar}[Symbol.iterator] === 'function' ? Array.from(${srcVar}, (v, i) => [v, i, i]) : ${srcVar} && typeof ${srcVar} === 'object' ? Object.entries(${srcVar}).map(([k, v], i) => [v, k, i]) : []`,
    getKeyFn,
    ...createRowLines,
    ...hydrateRowLines,
    `  ${domHelpers.reconcileKeyed}(${hostElVar}, ${stateVar}, ${entriesVar}, __getKey, __createRow, __hydrateRow, ${canHydrate ? topRoots.length : 0}, ${skipParam ? 'Boolean(__skipDom)' : 'false'})`,
    ...refSyncLines,
    `}`,
  ]

  return {
    stateInitLines,
    fnCode: lines.join('\n'),
    usesEffect,
    stopCode: `for (const __r of ${stateVar}.map.values()) __r.stop?.(); ${stateVar}.map.clear()`,
  }
}
