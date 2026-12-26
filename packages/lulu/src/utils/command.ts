import type { LuCommandItem } from '../types.js'

export interface CommandShortcutEntry {
  key: string
  isConnected: () => boolean
  isOpen: () => boolean
  toggle: () => void
}

interface CommandShortcutStore {
  entries: CommandShortcutEntry[]
  bound: boolean
}

const SHORTCUT_STORE_KEY = '__luCommandShortcuts__'
const indexCache = new Map<string, readonly LuCommandItem[]>()
const inflightRequests = new Map<string, Promise<readonly LuCommandItem[]>>()

const SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+\-.]*:/

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }
  return false
}

function isSafeRelativePrefix(prefix: string): boolean {
  if (!prefix || prefix.startsWith('//') || prefix.startsWith('/\\') || prefix.includes('\\')) {
    return false
  }
  return prefix.startsWith('./') || prefix.startsWith('../') || prefix.startsWith('/')
}

export function isSafeCommandHref(raw: string): boolean {
  const trimmed = raw.trim()
  if (
    !trimmed ||
    hasControlChar(trimmed) ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\')
  ) {
    return false
  }
  if (SCHEME_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
      return false
    }
  }
  const firstSegment = trimmed.split(/[/?#]/, 1)[0] ?? ''
  if (firstSegment.includes(':')) {
    return false
  }
  return true
}

export function resolveCommandHref(raw: string, hrefPrefix = ''): string {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return ''
  }
  if (SCHEME_RE.test(trimmed)) {
    return isSafeCommandHref(trimmed) ? trimmed : ''
  }
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('../')) {
    return isSafeCommandHref(trimmed) ? trimmed : ''
  }
  const prefix = hrefPrefix.trim()
  if (isSafeRelativePrefix(prefix)) {
    if (trimmed.includes('\\')) {
      return ''
    }
    const base = prefix.endsWith('/') ? prefix : `${prefix}/`
    const rel = trimmed.startsWith('./') ? trimmed.slice(2) : trimmed
    return isSafeCommandHref(rel) ? `${base}${rel}` : ''
  }
  return isSafeCommandHref(trimmed) ? trimmed : ''
}

export function normalizeCommandItems(payload: unknown): LuCommandItem[] {
  const rawList = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : []

  const normalized: LuCommandItem[] = []
  for (let idx = 0; idx < rawList.length; idx += 1) {
    const entry = rawList[idx]
    if (!entry || typeof entry !== 'object') {
      continue
    }
    const rec = entry as Record<string, unknown>
    const title = typeof rec.title === 'string' ? rec.title.trim() : ''
    if (!title) {
      continue
    }
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `cmd-${idx}`
    const group = typeof rec.group === 'string' && rec.group.trim() ? rec.group.trim() : '结果'
    const subtitle = typeof rec.subtitle === 'string' ? rec.subtitle : undefined
    const href = typeof rec.href === 'string' ? rec.href : undefined
    const keywords = typeof rec.keywords === 'string' ? rec.keywords : undefined
    normalized.push({ id, title, subtitle, group, href, keywords })
  }
  return normalized
}

export function clearCommandIndexCache(url?: string): void {
  if (url) {
    indexCache.delete(url)
    inflightRequests.delete(url)
    return
  }
  indexCache.clear()
  inflightRequests.clear()
}

export async function fetchCommandIndex(url: string): Promise<readonly LuCommandItem[]> {
  const trimmed = url.trim()
  if (!trimmed) {
    return []
  }
  const cached = indexCache.get(trimmed)
  if (cached) {
    return cached
  }
  const pending = inflightRequests.get(trimmed)
  if (pending) {
    return pending
  }

  const request = (async () => {
    const response = await fetch(trimmed)
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const payload: unknown = await response.json()
    const items = normalizeCommandItems(payload)
    indexCache.set(trimmed, items)
    return items
  })()

  inflightRequests.set(trimmed, request)
  try {
    return await request
  } finally {
    inflightRequests.delete(trimmed)
  }
}

export function renderRemoteCommandItems(
  container: HTMLElement,
  items: readonly LuCommandItem[],
  idPrefix: string,
): void {
  container.querySelectorAll('[data-cmd-item]').forEach((el) => {
    el.remove()
  })
  if (items.length === 0) {
    return
  }
  const scopeAttr = Array.from(container.attributes).find((attr) =>
    attr.name.startsWith('data-v-'),
  )?.name
  const frag = document.createDocumentFragment()
  const anchor = container.querySelector('.lu-cmd-empty')

  items.forEach((item, idx) => {
    const btn = document.createElement('button')
    if (scopeAttr) btn.setAttribute(scopeAttr, '')
    btn.id = `${idPrefix}-opt-${idx}`
    btn.type = 'button'
    btn.setAttribute('role', 'option')
    btn.tabIndex = -1
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false')
    btn.className = idx === 0 ? 'lu-cmd-item lu-cmd-item--active' : 'lu-cmd-item'
    btn.setAttribute('data-cmd-item', '')
    btn.setAttribute('data-cmd-remote', '')
    btn.dataset.idx = String(idx)
    btn.dataset.search = `${item.title} ${item.subtitle ?? ''} ${item.group} ${item.keywords ?? ''}`

    const main = document.createElement('span')
    if (scopeAttr) main.setAttribute(scopeAttr, '')
    main.className = 'lu-cmd-item-main'

    const title = document.createElement('span')
    if (scopeAttr) title.setAttribute(scopeAttr, '')
    title.className = 'lu-cmd-item-title'
    title.textContent = item.title
    main.appendChild(title)

    if (item.subtitle) {
      const sub = document.createElement('span')
      if (scopeAttr) sub.setAttribute(scopeAttr, '')
      sub.className = 'lu-cmd-item-sub'
      sub.textContent = item.subtitle
      main.appendChild(sub)
    }

    const group = document.createElement('span')
    if (scopeAttr) group.setAttribute(scopeAttr, '')
    group.className = 'lu-cmd-item-group'
    group.textContent = item.group

    btn.appendChild(main)
    btn.appendChild(group)
    frag.appendChild(btn)
  })

  if (anchor) {
    container.insertBefore(frag, anchor)
  } else {
    container.appendChild(frag)
  }
}

export function registerCommandShortcut(entry: CommandShortcutEntry): void {
  if (typeof window === 'undefined') {
    return
  }
  const host = window as unknown as Record<string, CommandShortcutStore | undefined>
  const store: CommandShortcutStore = host[SHORTCUT_STORE_KEY] ?? { entries: [], bound: false }
  host[SHORTCUT_STORE_KEY] = store
  store.entries.push(entry)

  if (store.bound) {
    return
  }
  store.bound = true
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if ((!event.metaKey && !event.ctrlKey) || event.shiftKey || event.altKey) {
      return
    }
    const pressed = event.key.toLowerCase()
    store.entries = store.entries.filter((item) => item.isConnected())
    const matches = store.entries.filter((item) => item.key === pressed)
    if (matches.length === 0) {
      return
    }
    const openEntry = matches.find((item) => item.isOpen())
    if (openEntry) {
      event.preventDefault()
      openEntry.toggle()
      return
    }
    if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
      return
    }
    event.preventDefault()
    matches[matches.length - 1]?.toggle()
  })
}
