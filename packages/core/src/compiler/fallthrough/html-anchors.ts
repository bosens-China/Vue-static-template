import { parseDocument } from 'htmlparser2'
import {
  NODE_TYPES,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
  type TemplateSimpleExpressionNode,
} from '../../sfc/parse.js'
import { hasSvgChildren, isSvgOnlyTag } from '../../sfc/sfc-checker/constants.js'
import { VueStaticCompileError } from '../../types.js'
import { parseJsExpression, stripTsExpressionForEval } from '../../utils/ast.js'

export interface ParsedForExpr {
  valuePattern: string
  indexVar: string | null
  keyVar: string | null
  sourceExpr: string
}

interface CompilerCoreForParseResult {
  source: TemplateSimpleExpressionNode
  value?: TemplateSimpleExpressionNode
  key?: TemplateSimpleExpressionNode
  index?: TemplateSimpleExpressionNode
}

function stripSingleParamType(rawParam: string): string {
  const trimmed = rawParam.trim()
  if (!trimmed) return trimmed
  try {
    const arrowSrc = `(${trimmed}) => 0`
    const { expr } = parseJsExpression(arrowSrc)
    if (expr.type === 'ArrowFunctionExpression' && expr.params.length === 1) {
      const stripped = stripTsExpressionForEval(arrowSrc, expr)
      if (stripped === arrowSrc) return trimmed
      const strippedParsed = parseJsExpression(stripped)
      const fn = strippedParsed.expr
      if (fn.type === 'ArrowFunctionExpression' && fn.params.length === 1) {
        const sp = fn.params[0]!
        return stripped
          .slice(sp.start - strippedParsed.offsetShift, sp.end - strippedParsed.offsetShift)
          .trim()
      }
    }
  } catch {
    // Keep original param text if parsing fails
  }
  return trimmed
}

function isIdentChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    code === 36
  )
}

function findTopLevelForDelimiter(raw: string): { sepStart: number; sepEnd: number } | null {
  let depth = 0
  let i = 0
  const len = raw.length

  while (i < len) {
    const ch = raw.charCodeAt(i)
    if (ch === 39 || ch === 34 || ch === 96) {
      const quote = ch
      i++
      let tplBraceDepth = 0
      while (i < len) {
        const c = raw.charCodeAt(i)
        if (c === 92) {
          i += 2
          continue
        }
        if (quote === 96 && c === 36 && raw.charCodeAt(i + 1) === 123) {
          tplBraceDepth++
          i += 2
          continue
        }
        if (quote === 96 && tplBraceDepth > 0 && c === 125) {
          tplBraceDepth--
          i++
          continue
        }
        if (c === quote && tplBraceDepth === 0) {
          i++
          break
        }
        i++
      }
      continue
    }
    if (ch === 47 && raw.charCodeAt(i + 1) === 47) {
      i += 2
      while (i < len && raw.charCodeAt(i) !== 10) i++
      continue
    }
    if (ch === 47 && raw.charCodeAt(i + 1) === 42) {
      i += 2
      while (i < len && !(raw.charCodeAt(i) === 42 && raw.charCodeAt(i + 1) === 47)) i++
      i += 2
      continue
    }
    if (ch === 40 || ch === 91 || ch === 123) {
      depth++
      i++
      continue
    }
    if (ch === 41 || ch === 93 || ch === 125) {
      depth = Math.max(0, depth - 1)
      i++
      continue
    }
    if (depth === 0 && i > 0) {
      const word = raw.slice(i, i + 2)
      if (
        (word === 'in' || word === 'of') &&
        !isIdentChar(raw.charCodeAt(i - 1)) &&
        !isIdentChar(raw.charCodeAt(i + 2))
      ) {
        return { sepStart: i, sepEnd: i + 2 }
      }
    }
    i++
  }
  return null
}

function hasMatchingOuterParens(lhs: string): boolean {
  if (!lhs.startsWith('(') || !lhs.endsWith(')')) return false
  let depth = 0
  for (let i = 0; i < lhs.length; i++) {
    const ch = lhs.charCodeAt(i)
    if (ch === 39 || ch === 34 || ch === 96) {
      const quote = ch
      i++
      while (i < lhs.length && lhs.charCodeAt(i) !== quote) {
        if (lhs.charCodeAt(i) === 92) i++
        i++
      }
      continue
    }
    if (ch === 40) depth++
    else if (ch === 41) {
      depth--
      if (depth === 0 && i < lhs.length - 1) return false
    }
  }
  return depth === 0
}

export function parseForExpression(raw: string, file: string, line?: number): ParsedForExpr {
  const raiseInvalid = (): never => {
    throw new VueStaticCompileError({
      code: 'INVALID_V_FOR',
      message: `Invalid \`v-for="${raw}"\` expression. Use \`item in list\` or \`(item, index) in list\`.`,
      file,
      line,
    })
  }

  const delim = findTopLevelForDelimiter(raw)
  if (!delim) return raiseInvalid()

  const lhs = raw.slice(0, delim.sepStart).trim()
  const sourceExpr = raw.slice(delim.sepEnd).trim()
  if (!lhs || !sourceExpr) return raiseInvalid()

  try {
    parseJsExpression(sourceExpr)
  } catch {
    return raiseInvalid()
  }

  if (hasMatchingOuterParens(lhs)) {
    let parsedFn: ReturnType<typeof parseJsExpression>
    try {
      parsedFn = parseJsExpression(`${lhs} => {}`)
    } catch {
      return raiseInvalid()
    }
    if (parsedFn.expr.type !== 'ArrowFunctionExpression' || parsedFn.expr.params.length === 0) {
      return raiseInvalid()
    }
    const params = parsedFn.expr.params.map((p) =>
      stripSingleParamType(
        `${lhs} => {}`.slice(p.start - parsedFn.offsetShift, p.end - parsedFn.offsetShift),
      ),
    )
    if (!params[0]) return raiseInvalid()
    return {
      valuePattern: params[0],
      indexVar: params[1] || null,
      keyVar: params[2] || null,
      sourceExpr,
    }
  }

  try {
    parseJsExpression(`(${lhs}) => {}`)
  } catch {
    return raiseInvalid()
  }

  return {
    valuePattern: stripSingleParamType(lhs),
    indexVar: null,
    keyVar: null,
    sourceExpr,
  }
}

export function parseForDirective(dir: TemplateDirectiveNode, file: string): ParsedForExpr {
  const raw = dir.exp?.content.trim() ?? ''
  if (raw) {
    return parseForExpression(raw, file, dir.loc.start.line)
  }
  const coreParsed = (dir as unknown as { forParseResult?: CompilerCoreForParseResult })
    .forParseResult
  if (coreParsed?.source?.content?.trim() && coreParsed.value?.content?.trim()) {
    return {
      valuePattern: stripSingleParamType(coreParsed.value.content),
      indexVar: coreParsed.key?.content ? stripSingleParamType(coreParsed.key.content) : null,
      keyVar: coreParsed.index?.content ? stripSingleParamType(coreParsed.index.content) : null,
      sourceExpr: coreParsed.source.content.trim(),
    }
  }
  return parseForExpression(raw, file, dir.loc.start.line)
}

export const RESTRICTED_HTML_PARENT_TAGS = new Set([
  'select',
  'optgroup',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'colgroup',
])

const RESTRICTED_HTML_CHILD_TAGS = new Set([
  'option',
  'optgroup',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'col',
  'colgroup',
  'caption',
])

export const INLINE_HOST_TAGS = new Set(
  'a,abbr,b,bdi,bdo,br,button,cite,code,data,dfn,em,i,img,input,kbd,label,mark,output,q,s,samp,select,small,span,strong,sub,sup,svg,textarea,time,u,var,wbr'.split(
    ',',
  ),
)

const PHRASING_CONTAINER_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  ...INLINE_HOST_TAGS,
])

function collectConcreteElementTags(nodes: readonly TemplateChildNode[], out: string[]): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    const lower = node.tag.toLowerCase()
    if (lower === 'template') {
      collectConcreteElementTags(node.children, out)
    } else {
      out.push(lower)
    }
  }
}

export function resolveDynamicHostWrapper(
  elements: readonly TemplateElementNode[],
  parentTag: string | undefined,
  forceDisplayContents: boolean,
):
  | { kind: 'template' }
  | { kind: 'element'; tag: 'span' | 'div' | 'g' | 'tspan'; displayContents: boolean } {
  const parentLower = parentTag?.toLowerCase()
  if (parentLower && RESTRICTED_HTML_PARENT_TAGS.has(parentLower)) {
    return { kind: 'template' }
  }

  const concreteTags: string[] = []
  collectConcreteElementTags(elements, concreteTags)
  if (concreteTags.some((t) => RESTRICTED_HTML_CHILD_TAGS.has(t))) {
    return { kind: 'template' }
  }

  // An HTML wrapper would make the parser close the surrounding `<svg>` early.
  if (
    hasSvgChildren(parentLower) ||
    (concreteTags.length > 0 && concreteTags.every((t) => t !== 'svg' && isSvgOnlyTag(t)))
  ) {
    const inText = parentLower === 'text' || parentLower === 'tspan'
    return { kind: 'element', tag: inText ? 'tspan' : 'g', displayContents: false }
  }

  const hasTemplateBranch = elements.some((el) => el.tag.toLowerCase() === 'template')
  const isPhrasingParent = Boolean(parentLower && PHRASING_CONTAINER_TAGS.has(parentLower))
  const allBranchesInline =
    concreteTags.length > 0
      ? concreteTags.every((t) => INLINE_HOST_TAGS.has(t))
      : hasTemplateBranch && isPhrasingParent
  const useSpan = isPhrasingParent || allBranchesInline

  return {
    kind: 'element',
    tag: useSpan ? 'span' : 'div',
    displayContents: forceDisplayContents || hasTemplateBranch,
  }
}

export function formatTemplateAnchorHtml(
  attrName: 'data-if' | 'data-list',
  id: string,
  prerenderHtml: string,
): string {
  if (!prerenderHtml) {
    return `<template ${attrName}="${id}"></template>`
  }
  const doc = parseDocument(prerenderHtml, { withStartIndices: false })
  const topElementCount = doc.children.filter((c) => c.type === 'tag').length
  const countAttr = topElementCount > 0 ? ` data-vn="${topElementCount}"` : ''
  return `<template ${attrName}="${id}"${countAttr}></template>${prerenderHtml}`
}
