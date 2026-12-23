import { resolveModelTarget, validateModelModifiers } from '../../../compiler/fallthrough/model.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import { NODE_TYPES, getModifierName, type TemplateElementNode } from '../../../sfc/parse.js'
import { VueStaticCompileError } from '../../../types.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import { BOOLEAN_HTML_ATTRS, serializeVPreElementHtml, toCamelCase } from '../../../utils/html.js'
import {
  buildEventListenerStatement,
  buildNativeModelListenerLine,
  buildNativeModelSyncLine,
} from '../../dom-helpers.js'
import {
  buildAttrWrite,
  buildClassWrite,
  buildSpreadWrite,
  buildStyleWrite,
} from '../dom-templates.js'
import { resolveSignalBatchFnName } from '../listeners.js'
import { wrapNullishFallback } from '../shared-transform.js'
import { getDynamicTemplateRefsForKey } from '../template-ref/index.js'
import type { SubtreeEmitState } from './subtree-emit.js'
import { isSubtreeExprDynamic } from './subtree-text.js'

export function emitFineGrainedAttrsAndDirectives(
  el: TemplateElementNode,
  tagLower: string,
  varName: string,
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
  indent: string,
  skipStaticAttrs = false,
  mergeSlot?: number,
): { hasHtmlDirective: boolean; modelSyncLines: string[]; listenerLines: string[] } {
  let staticClass = ''
  let staticStyle = ''
  let inputType = 'text'
  let isMultipleSelect = false
  let hasHtmlDirective = false
  const modelSyncLines: string[] = []
  const listenerLines: string[] = []
  const deferredShowLines: string[] = []

  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.ATTRIBUTE) continue
    if (prop.name === 'class') {
      staticClass = prop.value?.content ?? ''
      if (!skipStaticAttrs) {
        state.createLines.push(
          `${indent}${varName}.setAttribute('class', ${JSON.stringify(staticClass)})`,
        )
      }
    } else if (prop.name === 'style') {
      staticStyle = prop.value?.content ?? ''
      if (!skipStaticAttrs) {
        state.createLines.push(
          `${indent}${varName}.setAttribute('style', ${JSON.stringify(staticStyle)})`,
        )
      }
    } else if (prop.name === 'ref') {
      const refKey = prop.value?.content ?? ''
      if (!skipStaticAttrs) {
        state.createLines.push(
          `${indent}${varName}.setAttribute('data-ref', ${JSON.stringify(refKey)})`,
        )
      }
      if (state.ctx.analyzed.useSignalRuntime && state.templateRefSyncs && refKey) {
        for (const tplRef of getDynamicTemplateRefsForKey(state.ctx.analyzed, refKey)) {
          state.templateRefSyncs.push({ refVarName: tplRef.name, elVarName: varName })
        }
      }
    } else {
      if (prop.name === 'type' && prop.value) inputType = prop.value.content
      if (prop.name === 'multiple') isMultipleSelect = true
      if (!skipStaticAttrs) {
        state.createLines.push(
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
      if (!prop.arg) {
        const raw = prop.exp?.content.trim() ?? '{}'
        const exprCode = state.rwExpr(raw, locals)
        const line = buildSpreadWrite(
          varName,
          { staticClass, staticStyle },
          wrapNullishFallback(exprCode, '{}'),
          state.domHelpers,
          mergeSlot,
        )
        state.createLines.push(`${indent}${line}`)
        if (isSubtreeExprDynamic(raw, state.ctx.reactiveVarNames, locals)) {
          state.bindings.push({
            code: `if (${varName}) ${line}`,
            deps: state.collectDeps(raw, locals),
          })
        }
        continue
      }

      const attrName = prop.arg.content
      if (attrName === 'key') continue
      const raw = prop.exp?.content.trim() || toCamelCase(attrName)
      const exprCode = state.rwExpr(raw, locals)
      const isDyn = isSubtreeExprDynamic(raw, state.ctx.reactiveVarNames, locals)
      let line = ''
      let updateLine = ''
      if (attrName === 'class') {
        line = buildClassWrite(varName, staticClass, exprCode, state.domHelpers, mergeSlot)
      } else if (attrName === 'style') {
        line = buildStyleWrite(varName, staticStyle, exprCode, state.domHelpers, mergeSlot)
      } else if (BOOLEAN_HTML_ATTRS.has(attrName)) {
        if (attrName === 'multiple') isMultipleSelect = true
        line = `${varName}.toggleAttribute(${JSON.stringify(attrName)}, Boolean(${exprCode}))`
      } else {
        const isFormValue =
          (tagLower === 'input' || tagLower === 'textarea' || tagLower === 'select') &&
          attrName === 'value'
        const syncProp = isFormValue
          ? `; const __sv = String(__v ?? ''); if (${varName}.value !== __sv) ${varName}.value = __sv`
          : ''
        const createSync = tagLower === 'textarea' && attrName === 'value' ? syncProp : ''
        line = buildAttrWrite(varName, attrName, exprCode, createSync)
        updateLine = buildAttrWrite(varName, attrName, exprCode, syncProp)
      }
      state.createLines.push(`${indent}${line}`)
      if (isDyn) {
        state.bindings.push({
          code: `if (${varName}) ${updateLine || line}`,
          deps: state.collectDeps(raw, locals),
        })
      }
      continue
    }

    if (prop.name === 'show') {
      const raw = prop.exp?.content.trim() ?? 'true'
      const exprCode = state.rwExpr(raw, locals)
      const line = `{ const __sh = Boolean(${exprCode}); ${varName}.__vsh = !__sh; ${varName}.style.display = __sh ? '' : 'none' }`
      deferredShowLines.push(`${indent}${line}`)
      if (isSubtreeExprDynamic(raw, state.ctx.reactiveVarNames, locals)) {
        state.bindings.push({
          code: `if (${varName}) ${line}`,
          deps: state.collectDeps(raw, locals),
        })
      }
      continue
    }

    if (prop.name === 'html') {
      hasHtmlDirective = true
      const raw = prop.exp?.content.trim() ?? "''"
      const exprCode = state.rwExpr(raw, locals)
      const line = `{ const __h = String(${wrapNullishFallback(exprCode, "''")}); if (${varName}.innerHTML !== __h) ${varName}.innerHTML = __h }`
      state.createLines.push(
        `${indent}${varName}.innerHTML = String(${wrapNullishFallback(exprCode, "''")})`,
      )
      if (isSubtreeExprDynamic(raw, state.ctx.reactiveVarNames, locals)) {
        state.bindings.push({
          code: `if (${varName}) ${line}`,
          deps: state.collectDeps(raw, locals),
        })
      }
      continue
    }

    if (prop.name === 'model') {
      if (prop.arg) {
        throw new VueStaticCompileError({
          code: 'INVALID_V_MODEL',
          message: `Named \`v-model:${prop.arg.content}\` argument is not supported on native HTML element \`<${el.tag}>\`.`,
          file: state.ctx.filePath ?? '<template>',
          line: prop.loc.start.line,
          column: prop.loc.start.column,
        })
      }
      const modifiers = validateModelModifiers(
        prop,
        el.tag,
        state.ctx.filePath ?? '<template>',
        'element',
      )
      const rawExpr = prop.exp?.content.trim() ?? ''
      const resolved = resolveModelTarget({
        rawExpr,
        analyzed: state.ctx.analyzed,
        staticSubs: state.staticSubs,
        file: state.ctx.filePath ?? '<template>',
        loc: prop.loc,
        kind: 'element',
        localVars: locals,
        enclosingForRootRefs: state.ctx.enclosingForRootRefs,
      })
      const valueExpr = state.rwExpr(rawExpr, locals)
      const inputTypeLower = inputType.toLowerCase()
      const updateSuffix = !state.ctx.analyzed.useSignalRuntime
        ? resolved.modelTargetVars
            .map((r) => state.refUpdateFnMap.get(r))
            .filter((fn): fn is string => Boolean(fn))
            .map((fn) => `; ${fn}()`)
            .join('')
        : ''
      const syncLine = buildNativeModelSyncLine({
        el: varName,
        tag: tagLower,
        inputType: inputTypeLower,
        valueExpr,
        isMultipleSelect,
        guardEl: true,
      })
      modelSyncLines.push(
        `${indent}${buildNativeModelSyncLine({
          el: varName,
          tag: tagLower,
          inputType: inputTypeLower,
          valueExpr,
          isMultipleSelect,
          guardEl: false,
        })}`,
      )
      const modelDeps = state.collectDeps(rawExpr, locals)
      for (const tv of resolved.modelTargetVars) modelDeps.add(tv)
      state.bindings.push({ code: syncLine, deps: modelDeps })
      listenerLines.push(
        `${indent}${buildNativeModelListenerLine({
          el: varName,
          tag: tagLower,
          inputType: inputTypeLower,
          valueExpr,
          assignLhs: resolved.assignLhs,
          safeRefMember: resolved.safeRefMember,
          isRefFn: state.ctx.analyzed.hygiene?.reactivityAliases.isRef,
          modifiers,
          isMultipleSelect,
          updateSuffix,
          optionalChain: true,
        })}`,
      )
      continue
    }

    if (prop.name === 'on' && prop.arg && prop.exp) {
      const rawHandler = prop.exp.content.trim()
      const evtExpr = state.ctx.analyzed.useSignalRuntime
        ? state.rwExpr(rawHandler, new Set([...locals, '$event']), true)
        : rawHandler
      const evtParamName = locals.has('event') ? state.allocator.allocate('__event') : 'event'
      const stmt = buildEventListenerStatement(
        varName,
        prop.arg.content,
        evtExpr,
        prop.modifiers.map(getModifierName),
        state.ctx.analyzed.useSignalRuntime ? new Set() : state.ctx.computedNames,
        state.ctx.analyzed.useSignalRuntime ? new Set() : state.ctx.templateRefNames,
        state.staticSubs,
        locals,
        evtParamName,
        state.ctx.analyzed.computedGetterMap,
        !state.ctx.analyzed.useSignalRuntime
          ? { refUpdateFnMap: state.refUpdateFnMap, mutatedRefsOut: state.ctx.mutatedRefs }
          : undefined,
        state.ctx.analyzed.emitVarName,
        state.ctx.analyzed.hygiene?.emitCallbackMap,
        resolveSignalBatchFnName(state.ctx.analyzed),
      )
      listenerLines.push(`${indent}if (${varName}) ${stmt}`)
    }
  }

  state.createLines.push(...deferredShowLines)
  return { hasHtmlDirective, modelSyncLines, listenerLines }
}

export function emitVPreFineGrainedElement(
  el: TemplateElementNode,
  varName: string,
  parentVar: string,
  adoptExpr: string | null,
  state: SubtreeEmitState,
  indent: string,
  isTopRoot: boolean,
): string {
  const scopeAttrs: string[] = []
  const isolated = isIsolatedInlinedElement(el)
  if (!isolated && state.ctx.scopeAttr && shouldScopeTemplateElement(el, state.ctx.scopeMatcher)) {
    scopeAttrs.push(state.ctx.scopeAttr)
  }
  if (!isolated && isTopRoot) {
    for (const s of state.ctx.slottedScopes ?? []) {
      if (shouldScopeTemplateElement(el, s.matcher)) scopeAttrs.push(s.attr)
    }
  }
  const tplVar = state.allocator.allocateNumbered('tpl')
  state.createLines.push(
    `${indent}const ${tplVar} = document.createElement('template')`,
    `${indent}${tplVar}.innerHTML = ${JSON.stringify(serializeVPreElementHtml(el, scopeAttrs))}`,
    `${indent}const ${varName} = ${tplVar}.content.firstElementChild`,
  )
  if (!isTopRoot || parentVar !== '__roots') {
    state.createLines.push(`${indent}${parentVar}.appendChild(${varName})`)
  }
  if (adoptExpr) state.adoptLines.push(`${indent}const ${varName} = ${adoptExpr}`)
  return varName
}
