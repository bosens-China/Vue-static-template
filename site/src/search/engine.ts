export interface SearchEntry {
  kind: 'doc' | 'api' | 'page'
  group: string
  pageTitle: string
  heading: string
  path: string
  content: string
}

export interface IndexedEntry extends SearchEntry {
  titleLower: string
  headingLower: string
  groupLower: string
  contentLower: string
  allLower: string
}

export interface SearchQueryResult {
  items: IndexedEntry[]
  tokens: string[]
  statusText: string
}

const MAX_RESULTS = 12

const QUICK_PATHS = [
  'docs/quick-start.html#install-and-config',
  'docs/syntax.html#script-and-style-blocks',
  'docs/eslint.html#eslint-config',
  'docs/ai.html#install-agent-skill',
  'api/vite-plugin.html#plugin-options',
  'playground/index.html',
]

const indexCache = new Map<string, Promise<IndexedEntry[]>>()

function kindBadge(kind: SearchEntry['kind']): string {
  if (kind === 'api') return 'API'
  if (kind === 'page') return '工具'
  return '文档'
}

export function loadSearchIndex(indexUrl: string): Promise<IndexedEntry[]> {
  const existing = indexCache.get(indexUrl)
  if (existing) return existing

  const promise = fetch(indexUrl)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json() as Promise<SearchEntry[]>
    })
    .then((entries) =>
      entries.map((entry) => {
        const titleLower = entry.pageTitle.toLowerCase()
        const headingLower = entry.heading.toLowerCase()
        const groupLower = entry.group.toLowerCase()
        const contentLower = entry.content.toLowerCase()
        return {
          ...entry,
          titleLower,
          headingLower,
          groupLower,
          contentLower,
          allLower: `${titleLower} ${headingLower} ${groupLower} ${contentLower}`,
        }
      }),
    )
    .catch((err) => {
      indexCache.delete(indexUrl)
      throw err
    })

  indexCache.set(indexUrl, promise)
  return promise
}

export function searchIndexedEntries(entries: IndexedEntry[], rawQuery: string): SearchQueryResult {
  const trimmed = rawQuery.trim()
  if (!trimmed) {
    const quick = QUICK_PATHS.map((p) => entries.find((item) => item.path === p)).filter(
      (item): item is IndexedEntry => Boolean(item),
    )
    return { items: quick, tokens: [], statusText: '推荐直达' }
  }

  const tokens = trimmed
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0)
  const scored: Array<{ item: IndexedEntry; score: number }> = []

  for (const item of entries) {
    let matchedAll = true
    let score = 0
    for (const token of tokens) {
      if (!item.allLower.includes(token)) {
        matchedAll = false
        break
      }
      if (item.headingLower === token || item.titleLower === token) score += 60
      if (item.headingLower.includes(token)) score += 30
      if (item.titleLower.includes(token)) score += 24
      if (item.groupLower.includes(token)) score += 10
      if (item.contentLower.includes(token)) score += 6
    }
    if (matchedAll) scored.push({ item, score })
  }

  scored.sort((a, b) => b.score - a.score)
  const items = scored.slice(0, MAX_RESULTS).map((entry) => entry.item)
  const statusText =
    scored.length > MAX_RESULTS
      ? `共找到 ${scored.length} 条结果（显示前 ${MAX_RESULTS} 条）`
      : `共找到 ${scored.length} 条结果`
  return { items, tokens, statusText }
}

function appendHighlightedText(parent: HTMLElement, text: string, tokens: string[]) {
  if (tokens.length === 0 || !text) {
    parent.textContent = text
    return
  }
  const lower = text.toLowerCase()
  const ranges: Array<[number, number]> = []
  for (const token of tokens) {
    let from = 0
    while (from < lower.length) {
      const idx = lower.indexOf(token, from)
      if (idx === -1) break
      ranges.push([idx, idx + token.length])
      from = idx + token.length
    }
  }
  if (ranges.length === 0) {
    parent.textContent = text
    return
  }
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const merged: Array<[number, number]> = []
  for (const [start, end] of ranges) {
    const prev = merged[merged.length - 1]
    if (prev && start <= prev[1]) {
      prev[1] = Math.max(prev[1], end)
    } else {
      merged.push([start, end])
    }
  }
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) parent.appendChild(document.createTextNode(text.slice(cursor, start)))
    const mark = document.createElement('mark')
    mark.className = 'sr-mark'
    mark.textContent = text.slice(start, end)
    parent.appendChild(mark)
    cursor = end
  }
  if (cursor < text.length) parent.appendChild(document.createTextNode(text.slice(cursor)))
}

function buildExcerpt(content: string, tokens: string[]): string {
  if (!content) return ''
  const lower = content.toLowerCase()
  let hit = -1
  for (const token of tokens) {
    const idx = lower.indexOf(token)
    if (idx !== -1 && (hit === -1 || idx < hit)) hit = idx
  }
  if (hit === -1) return content.length > 96 ? `${content.slice(0, 96)}⋯` : content
  const start = Math.max(0, hit - 28)
  const end = Math.min(content.length, start + 104)
  return `${start > 0 ? '⋯' : ''}${content.slice(start, end)}${end < content.length ? '⋯' : ''}`
}

export function renderSearchResults(options: {
  host: HTMLElement
  items: IndexedEntry[]
  tokens: string[]
  resolveHref: (relPath: string) => string
  onHover: (index: number) => void
  onSelect: () => void
}) {
  const { host, items, tokens, resolveHref, onHover, onSelect } = options
  host.replaceChildren()

  if (items.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'sr-empty'
    empty.textContent = '未找到匹配内容，试试换个关键词（如 eslint、npx skills、compileFile）。'
    host.appendChild(empty)
    return
  }

  const fragment = document.createDocumentFragment()
  items.forEach((item, idx) => {
    const link = document.createElement('a')
    link.className = idx === 0 ? 'sr-item is-active' : 'sr-item'
    link.href = resolveHref(item.path)
    link.setAttribute('role', 'option')
    link.setAttribute('aria-selected', idx === 0 ? 'true' : 'false')
    link.addEventListener('mouseenter', () => onHover(idx))
    link.addEventListener('click', () => onSelect())

    const top = document.createElement('div')
    top.className = 'sr-top'

    const badge = document.createElement('span')
    badge.className = `sr-badge sr-badge-${item.kind}`
    badge.textContent = kindBadge(item.kind)

    const meta = document.createElement('span')
    meta.className = 'sr-meta'
    appendHighlightedText(meta, `${item.group} · ${item.pageTitle}`, tokens)

    top.append(badge, meta)

    const heading = document.createElement('div')
    heading.className = 'sr-heading'
    appendHighlightedText(heading, item.heading || item.pageTitle, tokens)

    const excerpt = document.createElement('p')
    excerpt.className = 'sr-excerpt'
    appendHighlightedText(excerpt, buildExcerpt(item.content, tokens), tokens)

    link.append(top, heading, excerpt)
    fragment.appendChild(link)
  })
  host.appendChild(fragment)
}

export function syncActiveResultItem(
  host: HTMLElement,
  activeIndex: number,
  shouldScroll: boolean,
) {
  const links = host.querySelectorAll<HTMLAnchorElement>('a.sr-item')
  links.forEach((link, idx) => {
    const isActive = idx === activeIndex
    link.classList.toggle('is-active', isActive)
    link.setAttribute('aria-selected', isActive ? 'true' : 'false')
    if (isActive && shouldScroll) {
      link.scrollIntoView({ block: 'nearest' })
    }
  })
}
