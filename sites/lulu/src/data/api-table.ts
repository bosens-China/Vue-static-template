import { highlightCode } from '../utils/highlight.js'

type ApiTableKind = 'props' | 'events' | 'slots' | 'tokens'
type BadgeKind = 'prop' | 'event' | 'slot' | 'token'
type ApiColRole = 'name' | 'type' | 'default' | 'desc'

interface DetectedApiTable {
  readonly kind: ApiTableKind
  readonly hasParamsCol: boolean
  readonly hasDefaultCol: boolean
  readonly headers: readonly string[]
}

const TABLE_REGEX = /<table class="md-table">([\s\S]*?)<\/table>/g
const TBODY_REGEX = /<tbody>([\s\S]*?)<\/tbody>/
const ROW_REGEX = /<tr>([\s\S]*?)<\/tr>/g
const CELL_REGEX = /<td([^>]*)>([\s\S]*?)<\/td>/g
const SINGLE_CODE_REGEX = /^<code>((?:(?!<\/?code>)[\s\S])*)<\/code>$/

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderApiNameBadges(rawCode: string, defaultKind?: BadgeKind): string {
  const tokens = rawCode
    .split(/\s+\/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (tokens.length === 0 || (tokens.length === 1 && tokens[0] === '—')) {
    return '<span class="api-empty">—</span>'
  }

  return `<span class="api-badge-list">${tokens
    .map((token) => {
      const kind: BadgeKind =
        defaultKind === 'token' || token.startsWith('--')
          ? 'token'
          : token.startsWith('@') || defaultKind === 'event'
            ? 'event'
            : token.startsWith('#') || defaultKind === 'slot'
              ? 'slot'
              : 'prop'
      return `<code class="api-badge api-badge--${kind}">${escapeHtml(token)}</code>`
    })
    .join('')}</span>`
}

function needsShikiTypeHighlight(trimmed: string): boolean {
  if (!trimmed || trimmed === '—') {
    return false
  }
  if (/^(Slot|Event|Native Event)$/i.test(trimmed)) {
    return false
  }
  if (/[\u4e00-\u9fff]/.test(trimmed) && !/[|<>[\]{}()=>]/.test(trimmed)) {
    return false
  }
  return true
}

async function highlightTsTypeSnippet(trimmed: string): Promise<string> {
  const probe = `type _T =\n${trimmed}`
  const html = await highlightCode(probe, 'ts')
  const codeMatch = html.match(/<code>([\s\S]*?)<\/code>/)
  const typeLine = codeMatch?.[1].split('\n')[1]
  if (!typeLine) {
    return `<code class="api-type">${escapeHtml(trimmed)}</code>`
  }
  const inner = typeLine.replace(/^<span class="line">/, '').replace(/<\/span>$/, '')
  return `<code class="api-type shiki-inline">${inner.trim()}</code>`
}

function renderApiTypeCode(rawCode: string, highlightedTypes: ReadonlyMap<string, string>): string {
  const trimmed = rawCode.trim()
  if (!trimmed || trimmed === '—') {
    return '<span class="api-empty">—</span>'
  }
  if (/^(Slot|Event|Native Event)$/i.test(trimmed)) {
    return `<code class="api-type-kind">${escapeHtml(trimmed)}</code>`
  }
  if (/[\u4e00-\u9fff]/.test(trimmed) && !/[|<>[\]{}()=>]/.test(trimmed)) {
    return `<code class="api-type-plain">${escapeHtml(trimmed)}</code>`
  }
  return highlightedTypes.get(trimmed) ?? `<code class="api-type">${escapeHtml(trimmed)}</code>`
}

function renderApiDefaultCode(rawCode: string): string {
  const trimmed = rawCode.trim()
  if (!trimmed || trimmed === '—') {
    return '<span class="api-empty">—</span>'
  }
  return `<code class="api-default">${escapeHtml(trimmed)}</code>`
}

function detectApiTableKind(tableInnerHtml: string): DetectedApiTable | null {
  const headMatch = tableInnerHtml.match(/<thead>([\s\S]*?)<\/thead>/)
  if (!headMatch) {
    return null
  }
  const headers = [...headMatch[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].trim())
  const first = headers[0] ?? ''
  if (first === '名称' || first === '属性名' || first === '属性' || first === 'Name') {
    return {
      kind: 'props',
      hasParamsCol: headers[1] === '类型' || headers[1] === 'Type',
      hasDefaultCol: headers[2] === '默认值' || headers[2] === 'Default',
      headers,
    }
  }
  if (first === '事件名' || first === 'Event') {
    return {
      kind: 'events',
      hasParamsCol: headers[1] === '参数' || headers[1] === '类型' || headers[1] === 'Payload',
      hasDefaultCol: false,
      headers,
    }
  }
  if (first === '插槽名' || first === 'Slot') {
    return {
      kind: 'slots',
      hasParamsCol: headers[1] === '参数' || headers[1] === 'Props',
      hasDefaultCol: false,
      headers,
    }
  }
  if (
    first === 'Token' &&
    headers.length === 3 &&
    (headers[1] === '默认值' || headers[1] === 'Default')
  ) {
    return { kind: 'tokens', hasParamsCol: false, hasDefaultCol: true, headers }
  }
  return null
}

function resolveApiColRole(detected: DetectedApiTable, colIdx: number): ApiColRole {
  if (colIdx === 0) return 'name'
  if (detected.kind === 'props') {
    if (colIdx === 1 && detected.hasParamsCol) return 'type'
    if (colIdx === 2 && detected.hasDefaultCol) return 'default'
    return 'desc'
  }
  if (detected.kind === 'events' || detected.kind === 'slots') {
    if (colIdx === 1 && detected.hasParamsCol) return 'type'
    return 'desc'
  }
  if (colIdx === 1) return 'default'
  return 'desc'
}

function collectPendingTypeSnippets(html: string): Set<string> {
  const pending = new Set<string>()
  for (const tableMatch of html.matchAll(TABLE_REGEX)) {
    const inner = tableMatch[1]
    const detected = detectApiTableKind(inner)
    if (!detected) continue
    const bodyMatch = inner.match(TBODY_REGEX)
    if (!bodyMatch) continue
    for (const rowMatch of bodyMatch[1].matchAll(ROW_REGEX)) {
      let colIdx = 0
      for (const cellMatch of rowMatch[1].matchAll(CELL_REGEX)) {
        const role = resolveApiColRole(detected, colIdx)
        colIdx += 1
        if (role !== 'type') continue
        const codeOnly = cellMatch[2].trim().match(SINGLE_CODE_REGEX)
        if (!codeOnly) continue
        const raw = decodeHtmlEntities(codeOnly[1]).trim()
        if (needsShikiTypeHighlight(raw)) pending.add(raw)
      }
    }
  }
  return pending
}

export async function highlightApiTables(html: string): Promise<string> {
  const pendingTypes = [...collectPendingTypeSnippets(html)]
  const highlightedTypes = new Map<string, string>()

  if (pendingTypes.length > 0) {
    const results = await Promise.all(
      pendingTypes.map(async (raw) => [raw, await highlightTsTypeSnippet(raw)] as const),
    )
    for (const [raw, rendered] of results) {
      highlightedTypes.set(raw, rendered)
    }
  }

  return html.replace(TABLE_REGEX, (tableMatch, inner: string) => {
    const detected = detectApiTableKind(inner)
    if (!detected) return tableMatch
    const { kind, headers } = detected
    const enhanced = inner.replace(TBODY_REGEX, (_bodyMatch, bodyHtml: string) => {
      const nextBody = bodyHtml.replace(ROW_REGEX, (_rowMatch, rowHtml: string) => {
        let colIdx = 0
        const nextRow = rowHtml.replace(
          CELL_REGEX,
          (_cellMatch, attrs: string, cellContent: string) => {
            const currentCol = colIdx
            colIdx += 1
            const role = resolveApiColRole(detected, currentCol)
            const labelAttr = headers[currentCol]
              ? ` data-label="${escapeHtml(headers[currentCol])}"`
              : ''
            const cellAttrs = `${attrs} data-api-col="${role}"${labelAttr}`
            const trimmedContent = cellContent.trim()
            if (trimmedContent === '—') {
              return `<td${cellAttrs}><span class="api-empty">—</span></td>`
            }
            const codeOnly = trimmedContent.match(SINGLE_CODE_REGEX)
            if (!codeOnly) return `<td${cellAttrs}>${cellContent}</td>`
            const raw = decodeHtmlEntities(codeOnly[1])
            if (currentCol === 0) {
              const defaultBadge: BadgeKind | undefined =
                kind === 'events'
                  ? 'event'
                  : kind === 'slots'
                    ? 'slot'
                    : kind === 'tokens'
                      ? 'token'
                      : undefined
              return `<td${cellAttrs}>${renderApiNameBadges(raw, defaultBadge)}</td>`
            }
            if (role === 'type') {
              return `<td${cellAttrs}>${renderApiTypeCode(raw, highlightedTypes)}</td>`
            }
            if (role === 'default') {
              return `<td${cellAttrs}>${renderApiDefaultCode(raw)}</td>`
            }
            return `<td${cellAttrs}>${cellContent}</td>`
          },
        )
        return `<tr>${nextRow}</tr>`
      })
      return `<tbody>${nextBody}</tbody>`
    })
    return `<table class="md-table md-table--api md-table--${kind}">${enhanced}</table>`
  })
}
