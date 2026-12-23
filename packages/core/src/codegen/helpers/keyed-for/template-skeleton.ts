import { isDynamicMountNode } from '../../../compiler/dynamic-mount/types.js'
import { isIsolatedInlinedElement } from '../../../compiler/inline/scope-isolation.js'
import { NODE_TYPES, type TemplateChildNode, type TemplateElementNode } from '../../../sfc/parse.js'
import { isSvgOnlyTag } from '../../../sfc/sfc-checker/constants.js'
import { shouldScopeTemplateElement } from '../../../utils/css-match.js'
import {
  VOID_HTML_TAGS,
  escapeAttr,
  escapeTextNode,
  isValidHtmlAttrName,
} from '../../../utils/html.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import {
  isPureTextOnlyChildren,
  isSubtreeExprDynamic,
  mergeUnionDeps,
} from '../dynamic-if/subtree-text.js'
import { wrapNullishFallback } from '../shared-transform.js'

export const TEMPLATE_CLONE_MIN_ELEMENTS = 4

const DISALLOWED_TAGS = new Set(['template', 'math', 'script', 'style', 'noscript'])
const ALLOWED_DIRECTIVES = new Set(['bind', 'show', 'model', 'on'])
const TABLE_STRUCTURAL_TAGS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup'])
const BLOCK_IN_P_TAGS = new Set(
  'address,article,aside,blockquote,details,dialog,dd,div,dl,dt,fieldset,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hgroup,hr,li,main,nav,ol,p,pre,section,table,ul'.split(
    ',',
  ),
)

export interface AnalyzedTextRun {
  hasInterpolation: boolean
  staticText: string
  exprCode: string
  isDynamic: boolean
  hasNonEmptyStaticText: boolean
  deps: Set<string>
  endIndex: number
}

export interface DynamicTextPlan {
  kind: 'text'
  run: AnalyzedTextRun
  childNodeIndex: number
  prevElementIndex: number
}

export interface ElementPlan {
  kind: 'element'
  el: TemplateElementNode
  tagLower: string
  hasOwnDirectives: boolean
  pureTextRun: AnalyzedTextRun | null
  children: Array<ElementPlan | DynamicTextPlan>
  childNodeIndex: number
  childElementIndex: number
}

export function canUseTemplateClone(rootEl: TemplateElementNode): boolean {
  let elementCount = 0
  const visit = (el: TemplateElementNode, insideP: boolean): boolean => {
    if (el.isVPre || isDynamicMountNode(el)) return false
    const tagLower = el.tag.toLowerCase()
    if (DISALLOWED_TAGS.has(tagLower) || isSvgOnlyTag(tagLower)) return false
    if (insideP && BLOCK_IN_P_TAGS.has(tagLower)) return false
    elementCount++
    for (const prop of el.props) {
      if (prop.type === NODE_TYPES.ATTRIBUTE) {
        if (!isValidHtmlAttrName(prop.name)) return false
      } else if (prop.type === NODE_TYPES.DIRECTIVE) {
        if (!ALLOWED_DIRECTIVES.has(prop.name)) return false
        if ((prop.name === 'bind' && !prop.arg) || (prop.arg && !prop.arg.isStatic)) return false
      }
    }
    const nextInsideP = insideP || tagLower === 'p'
    const isTable = TABLE_STRUCTURAL_TAGS.has(tagLower)
    for (const child of el.children) {
      if (child.type === NODE_TYPES.COMMENT) continue
      if (child.type === NODE_TYPES.ELEMENT) {
        if (!visit(child, nextInsideP)) return false
      } else if (isTable && (child.type === NODE_TYPES.INTERPOLATION || child.content.trim())) {
        return false
      }
    }
    return true
  }
  return visit(rootEl, false) && elementCount >= TEMPLATE_CLONE_MIN_ELEMENTS
}

function analyzeTextRun(
  nodes: readonly TemplateChildNode[],
  startIndex: number,
  locals: ReadonlySet<string>,
  reactiveVarNames: ReadonlySet<string>,
  rwExpr: (raw: string, locals: ReadonlySet<string>) => string,
  collectDeps?: (raw: string, locals: ReadonlySet<string>) => Set<string>,
): AnalyzedTextRun | null {
  const parts: string[] = []
  const deps = new Set<string>()
  let staticText = ''
  let hasInterpolation = false
  let isDynamic = false
  let hasNonEmptyStaticText = false
  let cursor = startIndex - 1

  for (let i = startIndex; i < nodes.length; i++) {
    const n = nodes[i]!
    if (n.type === NODE_TYPES.COMMENT) {
      cursor = i
    } else if (n.type === NODE_TYPES.TEXT) {
      cursor = i
      if ((!n.content.trim() && n.content.includes('\n')) || !n.content.length) continue
      hasNonEmptyStaticText = true
      staticText += n.content
      parts.push(JSON.stringify(n.content))
    } else if (n.type === NODE_TYPES.INTERPOLATION) {
      cursor = i
      hasInterpolation = true
      const raw = n.content.content.trim()
      if (isSubtreeExprDynamic(raw, reactiveVarNames, locals)) {
        isDynamic = true
        if (collectDeps) mergeUnionDeps(deps, collectDeps(raw, locals))
      }
      parts.push(`String(${wrapNullishFallback(rwExpr(raw, locals), "''")})`)
    } else {
      break
    }
  }
  if (cursor < startIndex) return null
  return {
    hasInterpolation,
    staticText,
    exprCode: parts.length === 0 ? "''" : parts.length === 1 ? parts[0]! : parts.join(' + '),
    isDynamic,
    hasNonEmptyStaticText,
    deps,
    endIndex: cursor,
  }
}

function serializeOpenTagAttrs(
  el: TemplateElementNode,
  isTopRoot: boolean,
  ctx: DynamicRenderCodegenContext,
): string {
  const parts: string[] = []
  const seen = new Set<string>()
  const pushAttr = (name: string, val: string): void => {
    const key = name.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    parts.push(val === '' ? ` ${name}` : ` ${name}="${escapeAttr(val)}"`)
  }
  for (const prop of el.props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      pushAttr(prop.name === 'ref' ? 'data-ref' : prop.name, prop.value?.content ?? '')
    }
  }
  if (!isIsolatedInlinedElement(el)) {
    if (ctx.scopeAttr && shouldScopeTemplateElement(el, ctx.scopeMatcher)) {
      pushAttr(ctx.scopeAttr, '')
    }
    if (isTopRoot) {
      for (const s of ctx.slottedScopes ?? []) {
        if (shouldScopeTemplateElement(el, s.matcher)) pushAttr(s.attr, '')
      }
    }
  }
  return parts.join('')
}

export function buildSkeletonPlan(
  el: TemplateElementNode,
  isTopRoot: boolean,
  ctx: DynamicRenderCodegenContext,
  locals: ReadonlySet<string>,
  rwExpr: (raw: string, locals: ReadonlySet<string>) => string,
  collectDeps: ((raw: string, locals: ReadonlySet<string>) => Set<string>) | undefined,
  trackRefSyncs: boolean,
): { html: string; plan: ElementPlan } {
  const tagLower = el.tag.toLowerCase()
  const attrStr = serializeOpenTagAttrs(el, isTopRoot, ctx)
  const hasOwnDirectives = el.props.some(
    (p) =>
      (p.type === NODE_TYPES.DIRECTIVE &&
        !(p.name === 'bind' && p.arg?.content === 'key') &&
        ALLOWED_DIRECTIVES.has(p.name)) ||
      (trackRefSyncs && p.type === NODE_TYPES.ATTRIBUTE && p.name === 'ref'),
  )
  const plan: ElementPlan = {
    kind: 'element',
    el,
    tagLower,
    hasOwnDirectives,
    pureTextRun: null,
    children: [],
    childNodeIndex: 0,
    childElementIndex: 0,
  }
  if (VOID_HTML_TAGS.has(tagLower)) return { html: `<${el.tag}${attrStr}>`, plan }

  let innerHtml = ''
  if (el.children.length > 0 && isPureTextOnlyChildren(el.children)) {
    const run = analyzeTextRun(el.children, 0, locals, ctx.reactiveVarNames, rwExpr, collectDeps)
    if (run) {
      if (run.hasInterpolation) plan.pureTextRun = run
      else innerHtml = escapeTextNode(run.staticText)
    }
  } else if (el.children.length > 0) {
    let childNodeIdx = 0
    let childElemIdx = 0
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i]!
      if (child.type === NODE_TYPES.COMMENT) continue
      if (child.type === NODE_TYPES.TEXT || child.type === NODE_TYPES.INTERPOLATION) {
        const run = analyzeTextRun(
          el.children,
          i,
          locals,
          ctx.reactiveVarNames,
          rwExpr,
          collectDeps,
        )
        if (!run) continue
        i = run.endIndex
        if (!run.hasInterpolation) {
          if (run.staticText.length > 0) {
            innerHtml += escapeTextNode(run.staticText)
            childNodeIdx++
          }
        } else {
          innerHtml += ' '
          plan.children.push({
            kind: 'text',
            run,
            childNodeIndex: childNodeIdx++,
            prevElementIndex: childElemIdx - 1,
          })
        }
      } else if (child.type === NODE_TYPES.ELEMENT) {
        const sub = buildSkeletonPlan(child, false, ctx, locals, rwExpr, collectDeps, trackRefSyncs)
        innerHtml += sub.html
        if (
          sub.plan.hasOwnDirectives ||
          sub.plan.pureTextRun !== null ||
          sub.plan.children.length > 0
        ) {
          sub.plan.childNodeIndex = childNodeIdx
          sub.plan.childElementIndex = childElemIdx
          plan.children.push(sub.plan)
        }
        childNodeIdx++
        childElemIdx++
      }
    }
  }
  if ((tagLower === 'pre' || tagLower === 'textarea') && innerHtml.startsWith('\n')) {
    innerHtml = '\n' + innerHtml
  }
  return { html: `<${el.tag}${attrStr}>${innerHtml}</${el.tag}>`, plan }
}
