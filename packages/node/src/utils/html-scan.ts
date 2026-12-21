import { Parser } from 'htmlparser2'

export type AttrRecord = Record<string, string | boolean | undefined>

export interface ScannedAttr {
  rawName: string
  lowerName: string
  value: string | true
  quote: '"' | "'" | null
}

export interface ScannedSpan {
  start: number
  end: number
}

export interface ScannedElementTag {
  rawTagName: string
  openStart: number
  openEnd: number
  selfClosing: boolean
  attrs: ScannedAttr[]
  closeStart?: number
  closeEnd?: number
}

export interface HtmlShellScanResult {
  htmlTag: ScannedElementTag | null
  headTag: ScannedElementTag | null
  bodyTag: ScannedElementTag | null
  titleTag: ScannedSpan | null
  metaTags: ScannedElementTag[]
  canonicalLinkTag: ScannedElementTag | null
  vueStaticScripts: ScannedSpan[]
  outletComment: ScannedSpan | null
  emptyAppDiv: { openStart: number; openEnd: number; closeStart: number; closeEnd: number } | null
}

interface OpenElementFrame {
  lowerName: string
  isImplied: boolean
  tag: ScannedElementTag | null
  inForeign: boolean
  inHead: boolean
  inBody: boolean
  inTemplate: boolean
  isVueStaticScript: boolean
  hasChildContent: boolean
}

interface ParsedAttrEntry {
  rawName: string
  value: string | true
  raw: boolean
  quote: '"' | "'" | null
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function mergeClassLists(existing: string, incoming: string): string {
  const tokens: string[] = []
  const seen = new Set<string>()
  for (const raw of `${existing} ${incoming}`.split(/\s+/)) {
    const token = raw.trim()
    if (token && !seen.has(token)) {
      seen.add(token)
      tokens.push(token)
    }
  }
  return tokens.join(' ')
}

export function rebuildOpenTagWithAttrs(
  tag: ScannedElementTag,
  attrLayers: ReadonlyArray<AttrRecord | undefined>,
): string {
  const parsed = new Map<string, ParsedAttrEntry>()
  for (const attr of tag.attrs) {
    parsed.set(attr.lowerName, {
      rawName: attr.rawName,
      value: attr.value,
      raw: true,
      quote: attr.quote,
    })
  }

  for (const attrs of attrLayers) {
    if (!attrs) continue
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined) continue
      const lower = key.toLowerCase()
      if (val === false) {
        parsed.delete(lower)
        continue
      }
      if (lower === 'class' && typeof val === 'string') {
        const existing = parsed.get('class')
        const prevClass =
          existing && typeof existing.value === 'string'
            ? existing.raw
              ? existing.value.replace(/"/g, '&quot;')
              : escapeAttr(existing.value)
            : ''
        const incomingClass = val
          .split(/\s+/)
          .filter(Boolean)
          .map((token) => escapeAttr(token))
          .join(' ')
        const merged = mergeClassLists(prevClass, incomingClass)
        if (merged) {
          parsed.set('class', {
            rawName: existing?.rawName ?? key,
            value: merged,
            raw: true,
            quote: '"',
          })
        }
        continue
      }
      parsed.set(lower, {
        rawName: parsed.get(lower)?.rawName ?? key,
        value: val,
        raw: false,
        quote: '"',
      })
    }
  }

  const parts: string[] = []
  for (const entry of parsed.values()) {
    if (entry.value === true) {
      parts.push(entry.rawName)
    } else if (entry.raw) {
      if (entry.quote === "'") {
        parts.push(`${entry.rawName}='${entry.value}'`)
      } else if (entry.quote === '"') {
        parts.push(`${entry.rawName}="${entry.value}"`)
      } else {
        parts.push(`${entry.rawName}="${entry.value.replace(/"/g, '&quot;')}"`)
      }
    } else {
      parts.push(`${entry.rawName}="${escapeAttr(entry.value)}"`)
    }
  }
  const serialized = parts.length > 0 ? ` ${parts.join(' ')}` : ''
  return `<${tag.rawTagName}${serialized}${tag.selfClosing ? '/' : ''}>`
}

export function scanHtmlShell(shellHtml: string): HtmlShellScanResult {
  const result: HtmlShellScanResult = {
    htmlTag: null,
    headTag: null,
    bodyTag: null,
    titleTag: null,
    metaTags: [],
    canonicalLinkTag: null,
    vueStaticScripts: [],
    outletComment: null,
    emptyAppDiv: null,
  }

  const stack: OpenElementFrame[] = []
  let pendingRawTagName = ''
  let pendingLastTokenEnd = 0
  let pendingAttrs: ScannedAttr[] = []
  let headFrame: OpenElementFrame | null = null
  let bodyFrame: OpenElementFrame | null = null

  const parser = new Parser(
    {
      onopentagname() {
        pendingRawTagName = shellHtml.slice(parser.startIndex + 1, parser.endIndex)
        pendingLastTokenEnd = parser.endIndex
        pendingAttrs = []
      },
      onattribute(name, value, quote) {
        pendingLastTokenEnd = parser.endIndex
        if (quote === undefined) {
          pendingAttrs.push({
            rawName: name,
            lowerName: name.toLowerCase(),
            value: true,
            quote: null,
          })
        } else {
          pendingAttrs.push({
            rawName: name,
            lowerName: name.toLowerCase(),
            value,
            quote: quote === '"' || quote === "'" ? quote : null,
          })
        }
      },
      onopentag(lowerName, _attribs, isImplied) {
        if (isImplied) {
          stack.push({
            lowerName,
            isImplied: true,
            tag: null,
            inForeign: false,
            inHead: false,
            inBody: false,
            inTemplate: false,
            isVueStaticScript: false,
            hasChildContent: false,
          })
          return
        }

        const inForeign = stack.some((f) => f.lowerName === 'svg' || f.lowerName === 'math')
        const inHead = stack.some((f) => f.lowerName === 'head')
        const inBody = stack.some((f) => f.lowerName === 'body')
        const inTemplate = stack.some((f) => f.lowerName === 'template')
        const selfClosing = shellHtml.slice(pendingLastTokenEnd, parser.endIndex).trim() === '/'

        const tag: ScannedElementTag = {
          rawTagName: pendingRawTagName || lowerName,
          openStart: parser.startIndex,
          openEnd: parser.endIndex + 1,
          selfClosing,
          attrs: pendingAttrs,
        }
        pendingAttrs = []

        const isVueStaticScript =
          !inForeign &&
          lowerName === 'script' &&
          tag.attrs.some(
            (a) =>
              a.lowerName === 'type' &&
              typeof a.value === 'string' &&
              a.value.trim().toLowerCase() === 'vue-static',
          )

        if (!isVueStaticScript && stack.length > 0) {
          stack[stack.length - 1]!.hasChildContent = true
        }

        if (!result.htmlTag && !inForeign && lowerName === 'html') {
          result.htmlTag = tag
        } else if (!result.headTag && !inForeign && lowerName === 'head') {
          result.headTag = tag
        } else if (!result.bodyTag && !inForeign && lowerName === 'body') {
          result.bodyTag = tag
        } else if (!inForeign && !inBody && !inTemplate && lowerName === 'meta') {
          result.metaTags.push(tag)
        } else if (
          !result.canonicalLinkTag &&
          !inForeign &&
          !inBody &&
          !inTemplate &&
          lowerName === 'link' &&
          tag.attrs.some(
            (a) =>
              a.lowerName === 'rel' &&
              typeof a.value === 'string' &&
              a.value.toLowerCase().split(/\s+/).includes('canonical'),
          )
        ) {
          result.canonicalLinkTag = tag
        }

        const frame: OpenElementFrame = {
          lowerName,
          isImplied: false,
          tag,
          inForeign,
          inHead,
          inBody,
          inTemplate,
          isVueStaticScript,
          hasChildContent: false,
        }
        if (tag === result.headTag) headFrame = frame
        if (tag === result.bodyTag) bodyFrame = frame
        stack.push(frame)
      },
      ontext(data) {
        if (stack.length > 0 && data.trim().length > 0) {
          stack[stack.length - 1]!.hasChildContent = true
        }
      },
      oncomment(data) {
        const inForeign = stack.some((f) => f.lowerName === 'svg' || f.lowerName === 'math')
        const inHead = stack.some((f) => f.lowerName === 'head')
        const inTemplate = stack.some((f) => f.lowerName === 'template')
        if (
          !result.outletComment &&
          !inForeign &&
          !inHead &&
          !inTemplate &&
          /^\s*(?:vue-static-outlet|app-html)\s*$/i.test(data)
        ) {
          result.outletComment = { start: parser.startIndex, end: parser.endIndex + 1 }
        } else if (stack.length > 0) {
          stack[stack.length - 1]!.hasChildContent = true
        }
      },
      onclosetag(_lowerName, isImplied) {
        const frame = stack.pop()
        if (!frame || frame.isImplied || !frame.tag) return

        const hasExplicitClose = !isImplied && shellHtml.startsWith('</', parser.startIndex)
        const closeStart = hasExplicitClose ? parser.startIndex : undefined
        let closeEnd: number | undefined
        if (hasExplicitClose) {
          const gt = shellHtml.indexOf('>', parser.endIndex)
          closeEnd = gt === -1 ? shellHtml.length : gt + 1
        }

        if (frame.isVueStaticScript) {
          let removeEnd = closeEnd ?? frame.tag.openEnd
          while (removeEnd < shellHtml.length && /\s/.test(shellHtml[removeEnd]!)) {
            removeEnd++
          }
          result.vueStaticScripts.push({ start: frame.tag.openStart, end: removeEnd })
          return
        }

        if (frame === headFrame && closeStart !== undefined && closeEnd !== undefined) {
          frame.tag.closeStart = closeStart
          frame.tag.closeEnd = closeEnd
        } else if (frame === bodyFrame && closeStart !== undefined && closeEnd !== undefined) {
          frame.tag.closeStart = closeStart
          frame.tag.closeEnd = closeEnd
        } else if (
          !result.titleTag &&
          frame.lowerName === 'title' &&
          !frame.inForeign &&
          !frame.inBody &&
          !frame.inTemplate &&
          closeEnd !== undefined
        ) {
          result.titleTag = { start: frame.tag.openStart, end: closeEnd }
        } else if (
          !result.emptyAppDiv &&
          frame.lowerName === 'div' &&
          !frame.inForeign &&
          !frame.inHead &&
          !frame.inTemplate &&
          !frame.hasChildContent &&
          closeStart !== undefined &&
          closeEnd !== undefined &&
          frame.tag.attrs.some((a) => a.lowerName === 'id' && a.value === 'app')
        ) {
          result.emptyAppDiv = {
            openStart: frame.tag.openStart,
            openEnd: frame.tag.openEnd,
            closeStart,
            closeEnd,
          }
        }
      },
    },
    {
      decodeEntities: false,
      lowerCaseAttributeNames: false,
    },
  )

  parser.end(shellHtml)
  return result
}
