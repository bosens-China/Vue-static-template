export interface ParsedFenceMeta {
  lang: string
  meta: string
  title?: string
  attrs: Record<string, string | boolean>
}

export interface ParsedContainerHeader {
  title?: string
  params: string
  attrs: Record<string, string | boolean>
}

export type MarkdownBlockSegment =
  | { kind: 'markdown'; text: string }
  | { kind: 'container'; name: string; header: ParsedContainerHeader; body: string }

const TOKEN_RE = /([a-zA-Z_][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))|[^\s]+/g
const ASCII_FLAG_RE = /^[a-zA-Z_][\w-]*$/
const OPEN_CONTAINER_RE = /^(:{3,})[ \t]*([a-zA-Z_][\w-]*)(?:[ \t]+(.*))?$/
const FENCE_RE = /^(`{3,}|~{3,})/

function parseAttrsAndRemainder(raw: string): {
  attrs: Record<string, string | boolean>
  remainder: string[]
  hasKeyValue: boolean
} {
  const attrs: Record<string, string | boolean> = {}
  const remainder: string[] = []
  let hasKeyValue = false

  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN_RE.exec(raw)) !== null) {
    const key = match[1]
    if (key !== undefined) {
      hasKeyValue = true
      attrs[key] = match[2] ?? match[3] ?? match[4] ?? ''
    } else {
      remainder.push(match[0])
    }
  }
  return { attrs, remainder, hasKeyValue }
}

/** @internal */
export function parseFenceMeta(rawInfo: string): ParsedFenceMeta {
  const trimmed = rawInfo.trim()
  if (!trimmed) return { lang: '', meta: '', attrs: {} }
  const firstWs = trimmed.search(/\s/)
  const lang = firstWs === -1 ? trimmed : trimmed.slice(0, firstWs)
  const meta = firstWs === -1 ? '' : trimmed.slice(firstWs + 1).trim()
  if (!meta) return { lang, meta: '', attrs: {} }

  const { attrs, remainder } = parseAttrsAndRemainder(meta)
  for (const token of remainder) {
    if (ASCII_FLAG_RE.test(token)) attrs[token] = true
  }
  const title = typeof attrs.title === 'string' ? attrs.title : undefined
  return {
    lang,
    meta,
    ...(title !== undefined ? { title } : {}),
    attrs,
  }
}

/** @internal */
export function parseContainerHeader(rawHeader: string): ParsedContainerHeader {
  const params = rawHeader.trim()
  if (!params) return { params: '', attrs: {} }

  const { attrs, remainder, hasKeyValue } = parseAttrsAndRemainder(params)
  const titleParts: string[] = []
  for (const token of remainder) {
    if (hasKeyValue && ASCII_FLAG_RE.test(token)) {
      attrs[token] = true
    } else {
      titleParts.push(token)
    }
  }
  const title =
    typeof attrs.title === 'string'
      ? attrs.title
      : titleParts.length > 0
        ? titleParts.join(' ')
        : undefined
  return {
    ...(title !== undefined ? { title } : {}),
    params,
    attrs,
  }
}

function isClosingContainerLine(trimmedLine: string, minColons: number): boolean {
  if (trimmedLine.length < minColons) return false
  for (let i = 0; i < trimmedLine.length; i++) {
    if (trimmedLine[i] !== ':') return false
  }
  return true
}

function updateFenceState(
  trimmedLine: string,
  activeFence: { char: string; len: number } | null,
): { char: string; len: number } | null {
  const m = FENCE_RE.exec(trimmedLine)
  if (!m) return activeFence
  const marker = m[1]!
  const ch = marker[0]!
  if (!activeFence) {
    // CommonMark §4.5: backtick info strings cannot contain backticks (so ```` ```ts``` ```` is inline code).
    if (ch === '`' && trimmedLine.slice(marker.length).includes('`')) return null
    return { char: ch, len: marker.length }
  }
  if (activeFence.char === ch && marker.length >= activeFence.len && trimmedLine === marker) {
    return null
  }
  return activeFence
}

/**
 * Split a Markdown document into plain Markdown slices and registered `:::name ... :::` containers.
 * Respects fenced code blocks (` ``` ` / `~~~`) and supports nesting via colon length (`::::` wrapping `:::`).
 * Unregistered container names remain plain Markdown.
 * @internal
 */
export function parseContainerBlocks(
  source: string,
  registeredNames: ReadonlySet<string>,
): MarkdownBlockSegment[] {
  if (registeredNames.size === 0 || !source.includes(':::')) {
    return [{ kind: 'markdown', text: source }]
  }

  const lines = source.split(/\r?\n/)
  const segments: MarkdownBlockSegment[] = []
  let mdLines: string[] = []
  let fence: { char: string; len: number } | null = null

  const flushMd = () => {
    if (mdLines.length > 0) {
      segments.push({ kind: 'markdown', text: mdLines.join('\n') })
      mdLines = []
    }
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    const trimmed = line.trim()

    if (!fence) {
      const openMatch = OPEN_CONTAINER_RE.exec(trimmed)
      if (openMatch && registeredNames.has(openMatch[2]!)) {
        const markerLen = openMatch[1]!.length
        const name = openMatch[2]!
        const rawHeader = openMatch[3] ?? ''
        const bodyLines: string[] = []
        let innerFence: { char: string; len: number } | null = null
        let closed = false
        let j = i + 1
        while (j < lines.length) {
          const innerLine = lines[j]!
          const innerTrimmed = innerLine.trim()
          if (!innerFence && isClosingContainerLine(innerTrimmed, markerLen)) {
            closed = true
            j++
            break
          }
          innerFence = updateFenceState(innerTrimmed, innerFence)
          bodyLines.push(innerLine)
          j++
        }
        if (closed) {
          flushMd()
          segments.push({
            kind: 'container',
            name,
            header: parseContainerHeader(rawHeader),
            body: bodyLines.join('\n'),
          })
          i = j
          continue
        }
      }
    }

    fence = updateFenceState(trimmed, fence)
    mdLines.push(line)
    i++
  }

  flushMd()
  return segments.length > 0 ? segments : [{ kind: 'markdown', text: '' }]
}
