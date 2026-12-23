import type { ComponentRenderBindings } from '../../compiler/context.js'
import { resolveModelTarget, validateModelModifiers } from '../../compiler/fallthrough/model.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  getModifierName,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { BOOLEAN_HTML_ATTRS, toCamelCase } from '../../utils/html.js'
import {
  buildEventListenerStatement,
  buildNativeModelListenerLine,
  buildNativeModelSyncLine,
} from '../dom-helpers.js'
import { refUpdateFnName } from '../ref-deps.js'
import { wrapNullishFallback } from './shared-transform.js'

export function resolveSignalBatchFnName(analyzed: AnalyzedScript): string | undefined {
  if (!analyzed.useSignalRuntime) return undefined
  for (const tplRef of analyzed.templateRefs.values()) {
    if (tplRef.dynamic) return undefined
  }
  return analyzed.hygiene?.reactivityAliases.batch ?? 'batch'
}

export function buildListenerLines(
  bindings: ComponentRenderBindings,
  refUpdateFnMap: ReadonlyMap<string, string>,
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  resolveElVar: (name: string) => string,
  useSignalRuntime = false,
  computedGetterMap?: ReadonlyMap<string, string>,
  emitVarName: string | null = null,
  emitCallbackMap?: ReadonlyMap<string, string>,
  isRefFn?: string,
  batchFnName?: string,
): string[] {
  const lines: string[] = []
  for (const mb of bindings.modelBindings) {
    const el = resolveElVar(mb.varName)
    const targets = mb.targetVars ?? (mb.targetVar ? [mb.targetVar] : [])
    const updateSuffix = !useSignalRuntime
      ? targets
          .map((tv) => refUpdateFnMap.get(tv))
          .filter((fn): fn is string => Boolean(fn))
          .map((fn) => `; ${fn}()`)
          .join('')
      : ''
    lines.push(
      buildNativeModelListenerLine({
        el,
        tag: mb.tag,
        inputType: mb.inputType,
        valueExpr: mb.valueExpr,
        assignLhs: mb.assignLhs,
        safeRefMember: mb.safeRefMember,
        isRefFn,
        modifiers: mb.modifiers,
        isMultipleSelect: mb.isMultipleSelect,
        updateSuffix,
        optionalChain: true,
      }),
    )
  }

  const emptySubs = new Map<string, unknown>()
  for (const eb of bindings.eventBindings) {
    const el = resolveElVar(eb.varName)
    const stmt = buildEventListenerStatement(
      el,
      eb.eventName,
      eb.handlerExpr,
      eb.modifiers,
      computedNames,
      templateRefNames,
      emptySubs,
      undefined,
      'event',
      computedGetterMap,
      !useSignalRuntime ? { refUpdateFnMap } : undefined,
      emitVarName,
      emitCallbackMap,
      useSignalRuntime ? batchFnName : undefined,
    )
    lines.push(`if (${el}) ${stmt}`)
  }
  return lines
}

export function emitDynamicElementBind(params: {
  prop: TemplateDirectiveNode
  tagLower?: string
  varName: string
  indent: string
  staticClass: string
  staticStyle: string
  lines: string[]
  evalBindExpr: (raw: string) => string
  domHelpers?: { toClass: string; toStyle: string; bindAttrs: string }
}): boolean {
  const { prop, tagLower, varName, indent, staticClass, staticStyle, lines } = params
  const { evalBindExpr, domHelpers } = params
  const bindAttrsFn = domHelpers?.bindAttrs ?? '__bindAttrs'
  const toClassFn = domHelpers?.toClass ?? '__toClass'
  const toStyleFn = domHelpers?.toStyle ?? '__toStyle'
  if (!prop.arg) {
    const exprCode = evalBindExpr(prop.exp?.content.trim() ?? '{}')
    lines.push(
      `${indent}${bindAttrsFn}(${varName}, Object.entries(${wrapNullishFallback(exprCode, '{}')}), ${JSON.stringify(staticClass)}, ${JSON.stringify(staticStyle)})`,
    )
    return false
  }
  const attrName = prop.arg.content
  if (attrName === 'key') return false
  const exprCode = evalBindExpr(prop.exp?.content.trim() || toCamelCase(attrName))
  if (attrName === 'class') {
    const basePart = staticClass ? `${JSON.stringify(staticClass)} + ' ' + ` : ''
    lines.push(
      `${indent}{ const __c = (${basePart}${toClassFn}(${exprCode})).trim(); if (__c) ${varName}.setAttribute('class', __c); else ${varName}.removeAttribute('class') }`,
    )
    return false
  }
  if (attrName === 'style') {
    const basePart = staticStyle ? `${JSON.stringify(staticStyle + '; ')} + ` : ''
    lines.push(
      `${indent}{ const __s = (${basePart}${toStyleFn}(${exprCode})).trim(); if (__s) ${varName}.setAttribute('style', __s); else ${varName}.removeAttribute('style'); if (${varName}.__vsh) ${varName}.style.display = 'none' }`,
    )
    return false
  }
  if (BOOLEAN_HTML_ATTRS.has(attrName)) {
    lines.push(
      `${indent}${varName}.toggleAttribute(${JSON.stringify(attrName)}, Boolean(${exprCode}))`,
    )
    return attrName === 'multiple'
  }
  const syncProp =
    tagLower === 'textarea' && attrName === 'value'
      ? `; const __sv = String(__v ?? ''); if (${varName}.value !== __sv) ${varName}.value = __sv`
      : ''
  lines.push(
    `${indent}{ const __v = ${exprCode}; if (__v == null || __v === false) ${varName}.removeAttribute(${JSON.stringify(attrName)}); else ${varName}.setAttribute(${JSON.stringify(attrName)}, String(__v))${syncProp} }`,
  )
  return false
}

export function emitDynamicElementModel(params: {
  prop: TemplateDirectiveNode
  elTag: string
  tagLower: string
  inputType: string
  isMultipleSelect: boolean
  varName: string
  indent: string
  file: string
  analyzed: AnalyzedScript
  staticSubs: ReadonlyMap<string, unknown>
  localVars: ReadonlySet<string>
  enclosingForRootRefs?: readonly string[]
  valueExpr: string
  refUpdateFnMap?: ReadonlyMap<string, string>
  syncLinesOut: string[]
  listenerLinesOut: string[]
}): void {
  const { prop, elTag, tagLower, inputType, isMultipleSelect, varName, indent, file } = params
  const { analyzed, staticSubs, localVars, enclosingForRootRefs, valueExpr, refUpdateFnMap } =
    params
  const { syncLinesOut, listenerLinesOut } = params

  if (prop.arg) {
    throw new VueStaticCompileError({
      code: 'INVALID_V_MODEL',
      message: `Named \`v-model:${prop.arg.content}\` argument is not supported on native HTML element \`<${elTag}>\`.`,
      file,
      line: prop.loc.start.line,
      column: prop.loc.start.column,
    })
  }
  const modifiers = validateModelModifiers(prop, elTag, file, 'element')
  const rawExpr = prop.exp?.content.trim() ?? ''
  const resolved = resolveModelTarget({
    rawExpr,
    analyzed,
    staticSubs,
    file,
    loc: prop.loc,
    kind: 'element',
    localVars,
    enclosingForRootRefs,
  })
  const inputTypeLower = inputType.toLowerCase()
  const updateSuffix = !analyzed.useSignalRuntime
    ? resolved.modelTargetVars
        .map((r) => `; ${refUpdateFnMap?.get(r) ?? refUpdateFnName(r)}()`)
        .join('')
    : ''
  syncLinesOut.push(
    `${indent}${buildNativeModelSyncLine({
      el: varName,
      tag: tagLower,
      inputType: inputTypeLower,
      valueExpr,
      isMultipleSelect,
      guardEl: false,
    })}`,
  )
  listenerLinesOut.push(
    `${indent}${buildNativeModelListenerLine({
      el: varName,
      tag: tagLower,
      inputType: inputTypeLower,
      valueExpr,
      assignLhs: resolved.assignLhs,
      safeRefMember: resolved.safeRefMember,
      isRefFn: analyzed.hygiene?.reactivityAliases.isRef,
      modifiers,
      isMultipleSelect,
      updateSuffix,
      optionalChain: false,
    })}`,
  )
}

const EMPTY_NAMES: ReadonlySet<string> = new Set()

export function emitDynamicElementPropsAndDirectives(params: {
  el: TemplateElementNode
  tagLower: string
  varName: string
  indent: string
  filePath?: string
  analyzed: AnalyzedScript
  computedNames: ReadonlySet<string>
  templateRefNames: ReadonlySet<string>
  staticSubs: ReadonlyMap<string, unknown>
  localVars: ReadonlySet<string>
  enclosingForRootRefs?: readonly string[]
  refUpdateFnMap?: ReadonlyMap<string, string>
  mutatedRefs?: Set<string>
  domHelpers?: { toClass: string; toStyle: string; bindAttrs: string }
  lines: string[]
  rwExpr: (raw: string, locals?: ReadonlySet<string>, isEvent?: boolean) => string
  skipStaticAttrs?: boolean
}): {
  hasHtmlDirective: boolean
  deferredModelSyncLines: string[]
  deferredModelListenerLines: string[]
} {
  const { el, tagLower, varName, indent, filePath, analyzed, computedNames } = params
  const { templateRefNames, staticSubs, localVars, enclosingForRootRefs } = params
  const { refUpdateFnMap, mutatedRefs, domHelpers, lines, rwExpr, skipStaticAttrs = false } = params

  let staticClass = ''
  let staticStyle = ''
  let inputType = 'text'
  let isMultipleSelect = false
  let hasHtmlDirective = false
  const deferredShowLines: string[] = []
  const deferredModelSyncLines: string[] = []
  const deferredModelListenerLines: string[] = []

  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.ATTRIBUTE) continue
    if (prop.name === 'class') {
      staticClass = prop.value?.content ?? ''
      if (!skipStaticAttrs) {
        lines.push(`${indent}${varName}.setAttribute('class', ${JSON.stringify(staticClass)})`)
      }
    } else if (prop.name === 'style') {
      staticStyle = prop.value?.content ?? ''
      if (!skipStaticAttrs) {
        lines.push(`${indent}${varName}.setAttribute('style', ${JSON.stringify(staticStyle)})`)
      }
    } else if (prop.name === 'ref') {
      if (!skipStaticAttrs) {
        lines.push(
          `${indent}${varName}.setAttribute('data-ref', ${JSON.stringify(prop.value?.content ?? '')})`,
        )
      }
    } else {
      if (prop.name === 'type' && prop.value) inputType = prop.value.content
      if (prop.name === 'multiple') isMultipleSelect = true
      if (!skipStaticAttrs) {
        lines.push(
          `${indent}${varName}.setAttribute(${JSON.stringify(prop.name)}, ${JSON.stringify(prop.value?.content ?? '')})`,
        )
      }
    }
  }

  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.DIRECTIVE) continue
    if (
      prop.name === 'if' ||
      prop.name === 'else-if' ||
      prop.name === 'else' ||
      prop.name === 'for'
    ) {
      continue
    }
    if (prop.name === 'bind') {
      if (
        emitDynamicElementBind({
          prop,
          tagLower,
          varName,
          indent,
          staticClass,
          staticStyle,
          lines,
          evalBindExpr: (raw) => rwExpr(raw),
          domHelpers,
        })
      ) {
        isMultipleSelect = true
      }
      continue
    }
    if (prop.name === 'show') {
      const exprCode = rwExpr(prop.exp?.content.trim() ?? 'true')
      deferredShowLines.push(
        `${indent}${varName}.__vsh = !(${exprCode}); ${varName}.style.display = (${exprCode}) ? '' : 'none'`,
      )
      continue
    }
    if (prop.name === 'html') {
      hasHtmlDirective = true
      const exprCode = rwExpr(prop.exp?.content.trim() ?? "''")
      lines.push(`${indent}${varName}.innerHTML = String(${wrapNullishFallback(exprCode, "''")})`)
      continue
    }
    if (prop.name === 'model') {
      const rawExpr = prop.exp?.content.trim() ?? ''
      emitDynamicElementModel({
        prop,
        elTag: el.tag,
        tagLower,
        inputType,
        isMultipleSelect,
        varName,
        indent,
        file: filePath ?? '<template>',
        analyzed,
        staticSubs,
        localVars,
        enclosingForRootRefs,
        valueExpr: rwExpr(rawExpr),
        refUpdateFnMap,
        syncLinesOut: deferredModelSyncLines,
        listenerLinesOut: deferredModelListenerLines,
      })
      continue
    }
    if (prop.name === 'on' && prop.arg && prop.exp) {
      const evtExpr = analyzed.useSignalRuntime
        ? rwExpr(prop.exp.content.trim(), new Set([...localVars, '$event']), true)
        : prop.exp.content.trim()
      lines.push(
        `${indent}${buildEventListenerStatement(
          varName,
          prop.arg.content,
          evtExpr,
          prop.modifiers.map(getModifierName),
          analyzed.useSignalRuntime ? EMPTY_NAMES : computedNames,
          analyzed.useSignalRuntime ? EMPTY_NAMES : templateRefNames,
          staticSubs,
          localVars,
          'event',
          analyzed.computedGetterMap,
          !analyzed.useSignalRuntime && refUpdateFnMap
            ? { refUpdateFnMap, mutatedRefsOut: mutatedRefs }
            : undefined,
          analyzed.emitVarName,
          analyzed.hygiene?.emitCallbackMap,
          resolveSignalBatchFnName(analyzed),
        )}`,
      )
    }
  }

  lines.push(...deferredShowLines)
  return { hasHtmlDirective, deferredModelSyncLines, deferredModelListenerLines }
}
