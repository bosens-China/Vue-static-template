import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import {
  NODE_TYPES,
  getModifierName,
  type AstLoc,
  type TemplateChildNode,
  type TemplateDirectiveNode,
} from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import { extractFreeIdentifiers, parseJsExpression, sliceNodeSource } from '../../utils/ast.js'
import { evaluateStaticExpression, isDynamicExpression } from '../../utils/expr.js'
import { escapeHtml, escapeTextNode } from '../../utils/html.js'
import { getInitialReactiveScope, tryEvaluateInitialExpr } from '../../utils/initial-eval.js'
import { wrapNullishFallback } from '../../codegen/helpers/shared-transform.js'
import { buildComputedRefDeps } from '../../codegen/ref-deps.js'
import { rewriteTemplateExpr } from '../../codegen/signal-codegen.js'

const SUPPORTED_COMPONENT_MODEL_MODIFIERS = new Set(['trim', 'number'])
const SUPPORTED_ELEMENT_MODEL_MODIFIERS = new Set(['trim', 'number', 'lazy'])

export interface ModelMemberTarget {
  objExpr: string
  propExpr: string
  computed: boolean
}

export interface ResolvedModelTarget {
  assignLhs: string
  modelTargetVar?: string
  modelTargetVars: string[]
  isMemberTarget: boolean
  safeRefMember?: ModelMemberTarget
}

export function extractRootRefsFromExpr(
  rawExpr: string,
  analyzed: AnalyzedScript,
  localVars?: ReadonlySet<string>,
  enclosingForRootRefs?: readonly string[],
): string[] {
  const out = new Set<string>()
  const computedDeps = analyzed.computeds.size > 0 ? buildComputedRefDeps(analyzed) : null
  let usesEnclosingLocal = false
  for (const id of extractFreeIdentifiers(rawExpr)) {
    if (localVars?.has(id)) {
      usesEnclosingLocal = true
      continue
    }
    if (analyzed.refs.has(id)) {
      out.add(id)
    } else if (computedDeps?.has(id)) {
      for (const dep of computedDeps.get(id)!) {
        if (analyzed.refs.has(dep)) out.add(dep)
      }
    }
  }
  if (usesEnclosingLocal && enclosingForRootRefs) {
    for (const r of enclosingForRootRefs) out.add(r)
  }
  return [...out]
}

export function validateModelModifiers(
  prop: TemplateDirectiveNode,
  tag: string,
  file: string,
  kind: 'component' | 'element',
): string[] {
  const allowed =
    kind === 'component' ? SUPPORTED_COMPONENT_MODEL_MODIFIERS : SUPPORTED_ELEMENT_MODEL_MODIFIERS
  const supportedLabel = kind === 'component' ? '`.trim`, `.number`' : '`.trim`, `.number`, `.lazy`'
  const modifiers = prop.modifiers.map(getModifierName)
  for (const mod of modifiers) {
    if (!allowed.has(mod)) {
      throw new VueStaticCompileError({
        code: 'UNSUPPORTED_V_MODEL_MODIFIER',
        message: `Unsupported \`v-model\` modifier \`.${mod}\` on ${kind} \`<${tag}>\`. Supported modifiers: ${supportedLabel}.`,
        file,
        line: prop.loc.start.line,
        column: prop.loc.start.column,
      })
    }
  }
  return modifiers
}

export function resolveModelTarget(params: {
  rawExpr: string
  analyzed: AnalyzedScript
  staticSubs: ReadonlyMap<string, unknown>
  file: string
  loc?: AstLoc
  kind: 'component' | 'element'
  localVars?: ReadonlySet<string>
  enclosingForRootRefs?: readonly string[]
}): ResolvedModelTarget {
  const { rawExpr, analyzed, staticSubs, file, loc, kind, localVars, enclosingForRootRefs } = params
  const subject = kind === 'component' ? 'a component' : 'an element'
  if (!rawExpr) {
    throw new VueStaticCompileError({
      code: 'INVALID_V_MODEL',
      message: `\`v-model\` on ${subject} requires a writable ref or member expression.`,
      file,
      line: loc?.start.line,
      column: loc?.start.column,
    })
  }
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(rawExpr)
  } catch {
    throw new VueStaticCompileError({
      code: 'INVALID_V_MODEL',
      message: `Invalid \`v-model="${rawExpr}"\` expression on ${kind}.`,
      file,
      line: loc?.start.line,
      column: loc?.start.column,
    })
  }
  const node = parsed.expr
  if (node.type === 'Identifier') {
    const name = node.name
    if (localVars?.has(name)) {
      throw new VueStaticCompileError({
        code: 'INVALID_V_MODEL',
        message: `Cannot bind \`v-model="${name}"\` directly to \`v-for\` loop alias \`${name}\`. Bind a property or indexed path instead.`,
        file,
        line: loc?.start.line,
        column: loc?.start.column,
      })
    }
    if (analyzed.refs.has(name) || analyzed.models.has(name)) {
      return {
        assignLhs: analyzed.useSignalRuntime || analyzed.models.has(name) ? `${name}.value` : name,
        modelTargetVar: name,
        modelTargetVars: [name],
        isMemberTarget: false,
      }
    }
    const isReadonly =
      analyzed.computeds.has(name) ||
      analyzed.props.some((p) => p.localName === name) ||
      analyzed.staticConsts.some((c) => c.name === name) ||
      analyzed.staticDataImports.some((imp) => imp.bindings.some((b) => b.localName === name))
    if (isReadonly) {
      throw new VueStaticCompileError({
        code: 'INVALID_V_MODEL',
        message: `Cannot bind \`v-model="${name}"\` to a read-only prop, computed, or static const. Use a \`ref()\`.`,
        file,
        line: loc?.start.line,
        column: loc?.start.column,
      })
    }
    if (analyzed.composableBindings.has(name)) {
      return { assignLhs: `${name}.value`, modelTargetVars: [], isMemberTarget: false }
    }
    return { assignLhs: name, modelTargetVars: [], isMemberTarget: false }
  }

  if (node.type === 'MemberExpression' && !node.optional) {
    const objRaw = sliceNodeSource(rawExpr, {
      start: node.object.start - parsed.offsetShift,
      end: node.object.end - parsed.offsetShift,
    })
    const propRaw = sliceNodeSource(rawExpr, {
      start: node.property.start - parsed.offsetShift,
      end: node.property.end - parsed.offsetShift,
    })
    const objRewritten = rewriteTemplateExpr(objRaw, analyzed, staticSubs, localVars)
    const propExpr = node.computed
      ? rewriteTemplateExpr(propRaw, analyzed, staticSubs, localVars)
      : propRaw
    const lhs = node.computed ? `${objRewritten}[${propExpr}]` : `${objRewritten}.${propExpr}`
    let base: typeof node.object = node.object
    while (base.type === 'MemberExpression' && !base.optional) {
      base = base.object
    }
    let rootRefs: string[] = []
    let isComposableBase = false
    if (base.type === 'Identifier') {
      if (!localVars?.has(base.name)) {
        if (analyzed.refs.has(base.name) || analyzed.models.has(base.name)) {
          rootRefs = [base.name]
        } else if (analyzed.computeds.has(base.name)) {
          rootRefs = [...(buildComputedRefDeps(analyzed).get(base.name) ?? [])].filter((dep) =>
            analyzed.refs.has(dep),
          )
        } else if (analyzed.useSignalRuntime && analyzed.composableBindings.has(base.name)) {
          isComposableBase = true
        }
      } else if (enclosingForRootRefs?.length) {
        rootRefs = [...enclosingForRootRefs]
      }
    } else {
      rootRefs = extractRootRefsFromExpr(objRaw, analyzed, localVars, enclosingForRootRefs)
    }
    return {
      assignLhs: lhs,
      ...(rootRefs[0] ? { modelTargetVar: rootRefs[0] } : {}),
      modelTargetVars: rootRefs,
      isMemberTarget: true,
      ...(isComposableBase
        ? { safeRefMember: { objExpr: objRewritten, propExpr, computed: node.computed } }
        : {}),
    }
  }

  throw new VueStaticCompileError({
    code: 'INVALID_V_MODEL',
    message: `Unsupported \`v-model="${rawExpr}"\` target on ${kind}. Bind a \`ref\` or non-optional property path.`,
    file,
    line: loc?.start.line,
    column: loc?.start.column,
  })
}

export function buildModelValueRhs(
  modifiers: readonly string[],
  rawValExpr = '__v',
  autoNumber = false,
): string {
  let rhs = rawValExpr
  if (modifiers.includes('trim')) {
    rhs = `(typeof ${rhs} === 'string' ? ${rhs}.trim() : ${rhs})`
  }
  if (autoNumber || modifiers.includes('number')) {
    rhs = `((__raw) => { if (__raw === '' || __raw == null) return __raw; const __n = Number(__raw); return Number.isNaN(__n) ? __raw : __n })(${rhs})`
  }
  return rhs
}

export function buildModelAssignStmt(
  assignLhs: string,
  valueExpr: string,
  safeRefMember?: ModelMemberTarget,
  isRefFn = 'isRef',
): string {
  if (!safeRefMember) return `${assignLhs} = ${valueExpr}`
  const { objExpr, propExpr, computed } = safeRefMember
  if (computed) {
    return `{ const __mo = ${objExpr}; const __mk = ${propExpr}; const __t = __mo[__mk]; const __val = ${valueExpr}; ${isRefFn}(__t) ? (__t.value = __val) : (__mo[__mk] = __val) }`
  }
  return `{ const __mo = ${objExpr}; const __t = __mo.${propExpr}; const __val = ${valueExpr}; ${isRefFn}(__t) ? (__t.value = __val) : (__mo.${propExpr} = __val) }`
}

export function buildSignalMemberTrigger(_rootRef: string): string {
  return ''
}

export interface InitialNativeModelResult {
  textareaBody: string | null
  selectState?: { multiple: boolean; value: unknown }
}

export function applyInitialNativeModel(params: {
  rawExpr: string
  tagLower: string
  inputTypeLower: string
  attrs: Map<string, string | boolean>
  scope: Record<string, unknown>
  analyzed: AnalyzedScript
  localStaticVars: ReadonlySet<string>
}): InitialNativeModelResult {
  const { rawExpr, tagLower, inputTypeLower, attrs, scope, analyzed, localStaticVars } = params
  const initial = getInitialReactiveScope(scope, analyzed)
  const evaluated = tryEvaluateInitialExpr(
    rawExpr,
    initial,
    analyzed.reactiveVarNames,
    localStaticVars,
  )
  if (!evaluated.ok) {
    return { textareaBody: null }
  }
  const val = evaluated.value

  if (tagLower === 'input') {
    if (inputTypeLower === 'checkbox') {
      const checked = Array.isArray(val)
        ? typeof attrs.get('value') === 'string' &&
          val.some((item) => item != null && String(item) === attrs.get('value'))
        : Boolean(val)
      if (checked) attrs.set('checked', true)
      else attrs.delete('checked')
    } else if (inputTypeLower === 'radio') {
      const optVal = typeof attrs.get('value') === 'string' ? (attrs.get('value') as string) : 'on'
      if (val != null && optVal === String(val)) attrs.set('checked', true)
      else attrs.delete('checked')
    } else if (inputTypeLower !== 'file') {
      if (val != null) {
        const str = String(val)
        if (str !== '' || attrs.has('value')) attrs.set('value', str)
      } else {
        attrs.delete('value')
      }
    }
    return { textareaBody: null }
  }

  if (tagLower === 'textarea') return { textareaBody: val == null ? '' : escapeHtml(val) }
  if (tagLower === 'select') {
    return {
      textareaBody: null,
      selectState: { multiple: Boolean(attrs.get('multiple')), value: val },
    }
  }
  return { textareaBody: null }
}

function unescapeHtmlBasic(html: string): string {
  return html
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
}

export function applyInitialOptionSelected(
  attrs: Map<string, string | boolean>,
  childrenHtml: string,
  selectState: { multiple: boolean; value: unknown },
): void {
  const optionVal = attrs.has('value')
    ? String(attrs.get('value'))
    : unescapeHtmlBasic(childrenHtml)
        .replace(/[\t\n\f\r ]+/g, ' ')
        .trim()
  const { multiple, value } = selectState
  const isSelected =
    multiple && Array.isArray(value)
      ? value.some((v) => v != null && String(v) === optionVal)
      : value != null && String(value) === optionVal
  if (isSelected) attrs.set('selected', true)
}

export function tryRenderRcdataChildren(params: {
  children: readonly TemplateChildNode[]
  scope: Record<string, unknown>
  analyzed: AnalyzedScript
  staticSubs: ReadonlyMap<string, unknown>
  localStaticVars: ReadonlySet<string>
  filePath: string
}): { isDynamic: boolean; initialHtml: string; runtimeExpr: string } {
  const { children, scope, analyzed, staticSubs, localStaticVars, filePath } = params
  const reactiveVars = analyzed.reactiveVarNames
  let hasDynamic = false
  const runtimeParts: string[] = []
  let initialText = ''

  for (const child of children) {
    if (child.type === NODE_TYPES.COMMENT) continue
    if (child.type === NODE_TYPES.TEXT) {
      if (child.content.length > 0) {
        initialText += child.content
        runtimeParts.push(JSON.stringify(child.content))
      }
      continue
    }
    if (child.type === NODE_TYPES.INTERPOLATION) {
      const expr = child.content.content.trim()
      if (!isDynamicExpression(expr, reactiveVars, localStaticVars)) {
        const val = evaluateStaticExpression(expr, scope, filePath, child.loc.start.line)
        const str = val == null ? '' : String(val)
        initialText += str
        if (str.length > 0) runtimeParts.push(JSON.stringify(str))
      } else {
        hasDynamic = true
        const rw = rewriteTemplateExpr(expr, analyzed, staticSubs)
        runtimeParts.push(`String(${wrapNullishFallback(rw, "''")})`)
        const initial = getInitialReactiveScope(scope, analyzed)
        const initRes = tryEvaluateInitialExpr(expr, initial, reactiveVars, localStaticVars)
        if (initRes.ok && initRes.value != null) {
          initialText += String(initRes.value)
        }
      }
    }
  }

  return {
    isDynamic: hasDynamic,
    initialHtml: escapeTextNode(initialText),
    runtimeExpr: runtimeParts.length === 0 ? "''" : runtimeParts.join(' + '),
  }
}

export function formatPreservingLeadingNewline(tagLower: string, innerHtml: string): string {
  if (
    (tagLower === 'textarea' || tagLower === 'pre') &&
    (innerHtml.startsWith('\n') || innerHtml.startsWith('\r\n'))
  ) {
    return `\n${innerHtml}`
  }
  return innerHtml
}
