import { Parser, type Options as HtmlParserOptions } from 'htmlparser2'

const HTML_PARSER_OPTIONS: HtmlParserOptions = { withStartIndices: true, withEndIndices: true }
const OUTLET_COMMENT_DATA_RE = /^\s*(?:vue-static-outlet|app-html)\s*$/i

export interface AttrSpan {
  start: number
  end: number
  value: string
  quote: string | null | undefined
}

export interface HtmlShellAnalysis {
  vueStaticScripts: Array<{ start: number; end: number }>
  htmlTag: { attrInsertPos: number; langAttr?: AttrSpan } | null
  titleSpan: { start: number; end: number } | null
  metaTags: Array<{ start: number; end: number; nameAttr?: string; propertyAttr?: string }>
  canonicalLinkSpan: { start: number; end: number } | null
  alternateHreflangLinks: Array<{ start: number; end: number; hreflang: string }>
  headLinkHrefs: AttrSpan[]
  stylesheetHrefs: string[]
  hasSpeculationRules: boolean
  headCloseStart: number | null
  bodyCloseStart: number | null
  outletComment: { start: number; end: number } | null
  emptyAppDiv: { openEnd: number; closeStart: number } | null
}

interface StackFrame {
  name: string
  openStart: number
  openEnd: number
  id?: string
  inForeign: boolean
  inTemplate: boolean
  inHead: boolean
  inBody: boolean
  isImplied: boolean
  hasContent: boolean
  isVueStaticScript: boolean
}

export function analyzeHtmlShell(html: string): HtmlShellAnalysis {
  const analysis: HtmlShellAnalysis = {
    vueStaticScripts: [],
    htmlTag: null,
    titleSpan: null,
    metaTags: [],
    canonicalLinkSpan: null,
    alternateHreflangLinks: [],
    headLinkHrefs: [],
    stylesheetHrefs: [],
    hasSpeculationRules: false,
    headCloseStart: null,
    bodyCloseStart: null,
    outletComment: null,
    emptyAppDiv: null,
  }
  const stack: StackFrame[] = []
  let pendingAttrs: Map<string, AttrSpan> | null = null
  let parserRef!: Parser

  const parser = new Parser(
    {
      onparserinit(instance) {
        parserRef = instance
      },
      onopentagname() {
        pendingAttrs = new Map()
      },
      onattribute(name, value, quote) {
        if (!pendingAttrs || pendingAttrs.has(name)) return
        pendingAttrs.set(name, {
          start: parserRef.startIndex,
          end: parserRef.endIndex,
          value,
          quote,
        })
      },
      onopentag(name, attribs, isImplied) {
        const attrSpans = pendingAttrs ?? new Map<string, AttrSpan>()
        pendingAttrs = null
        const inForeign = stack.some((f) => f.name === 'svg' || f.name === 'math')
        const inTemplate = stack.some((f) => f.name === 'template')
        const inHead = stack.some((f) => f.name === 'head' && !f.inForeign && !f.inTemplate)
        const inBody = stack.some((f) => f.name === 'body' && !f.inForeign && !f.inTemplate)
        const openStart = parserRef.startIndex
        const openEnd = isImplied ? openStart : parserRef.endIndex + 1
        const scriptType = name === 'script' ? (attribs.type ?? '').trim().toLowerCase() : ''
        const isVueStaticScript =
          !isImplied && !inForeign && !inTemplate && scriptType === 'vue-static'

        if (!isImplied && !isVueStaticScript && stack.length > 0) {
          stack[stack.length - 1]!.hasContent = true
        }

        if (!isImplied && !inForeign && !inTemplate) {
          if (name === 'html' && !analysis.htmlTag) {
            let scan = openEnd - 2
            while (scan > openStart && /\s/.test(html[scan]!)) scan--
            analysis.htmlTag = {
              attrInsertPos: html[scan] === '/' ? scan : openEnd - 1,
              langAttr: attrSpans.get('lang'),
            }
          } else if (name === 'meta' && !inBody) {
            analysis.metaTags.push({
              start: openStart,
              end: openEnd,
              nameAttr: attribs.name,
              propertyAttr: attribs.property,
            })
          } else if (name === 'link') {
            const relTokens = (attribs.rel ?? '').toLowerCase().split(/\s+/)
            const isCanonical = relTokens.includes('canonical')
            if (!inBody && !analysis.canonicalLinkSpan && isCanonical) {
              analysis.canonicalLinkSpan = { start: openStart, end: openEnd }
            }
            if (!inBody && relTokens.includes('alternate') && attribs.hreflang) {
              analysis.alternateHreflangLinks.push({
                start: openStart,
                end: openEnd,
                hreflang: attribs.hreflang.toLowerCase(),
              })
            }
            const hrefSpan = attrSpans.get('href')
            if (hrefSpan && inHead && !isCanonical) analysis.headLinkHrefs.push(hrefSpan)
            if (!inBody && relTokens.includes('stylesheet') && attribs.href) {
              analysis.stylesheetHrefs.push(attribs.href)
            }
          } else if (name === 'script' && scriptType === 'speculationrules') {
            analysis.hasSpeculationRules = true
          }
        }

        stack.push({
          name,
          openStart,
          openEnd,
          id: attribs.id,
          inForeign,
          inTemplate,
          inHead,
          inBody,
          isImplied,
          hasContent: false,
          isVueStaticScript,
        })
      },
      ontext(data) {
        if (data.trim().length > 0 && stack.length > 0) stack[stack.length - 1]!.hasContent = true
      },
      oncomment(data) {
        const inHeadOrTemplate = stack.some(
          (f) => (f.name === 'head' && !f.inForeign) || f.name === 'template',
        )
        if (!inHeadOrTemplate && !analysis.outletComment && OUTLET_COMMENT_DATA_RE.test(data)) {
          analysis.outletComment = { start: parserRef.startIndex, end: parserRef.endIndex + 1 }
          return
        }
        if (stack.length > 0) stack[stack.length - 1]!.hasContent = true
      },
      onclosetag(name, isImplied) {
        const frame = stack.pop()
        if (!frame || frame.isImplied) return
        const closeStart = parserRef.startIndex
        const gt = html.indexOf('>', parserRef.endIndex)
        const closeEnd = !isImplied ? (gt === -1 ? html.length : gt + 1) : frame.openEnd

        if (frame.isVueStaticScript) {
          let end = closeEnd
          while (end < html.length && /\s/.test(html[end]!)) end++
          analysis.vueStaticScripts.push({ start: frame.openStart, end })
          return
        }
        if (frame.inForeign || frame.inTemplate || isImplied) return

        if (name === 'title' && !frame.inBody && !analysis.titleSpan) {
          analysis.titleSpan = { start: frame.openStart, end: closeEnd }
        } else if (name === 'head' && !frame.inBody && analysis.headCloseStart === null) {
          analysis.headCloseStart = closeStart
        } else if (name === 'body' && !frame.inHead) {
          analysis.bodyCloseStart = closeStart
        } else if (
          name === 'div' &&
          !frame.inHead &&
          !analysis.emptyAppDiv &&
          frame.id === 'app' &&
          !frame.hasContent
        ) {
          analysis.emptyAppDiv = { openEnd: frame.openEnd, closeStart }
        }
      },
    },
    HTML_PARSER_OPTIONS,
  )

  parser.end(html)
  return analysis
}
