export interface LuTocItem {
  id: string
  title: string
  level?: 2 | 3
}

/** Heading shape emitted by `usePage().headings` / `@vue-static-template/markdown`. */
export interface LuTocHeading {
  readonly id: string
  readonly text: string
  readonly depth: number
}

export type LuTocInputItem = LuTocItem | LuTocHeading

export interface LuTocNormalizeOptions {
  /** Minimum heading depth to include (default: 2, skips h1). */
  minDepth?: number
  /** Maximum heading depth to include (default: 3). */
  maxDepth?: number
}

/**
 * Normalize either classic `LuTocItem` (`{ id, title, level }`) or upstream
 * `PageHeading` (`{ id, text, depth }`) entries into `LuTocItem[]`.
 */
export function normalizeTocItems(
  items: readonly LuTocInputItem[],
  options: LuTocNormalizeOptions = {},
): LuTocItem[] {
  const minDepth =
    options.minDepth !== undefined && Number.isFinite(options.minDepth) ? options.minDepth : 2
  const maxDepth =
    options.maxDepth !== undefined && Number.isFinite(options.maxDepth) ? options.maxDepth : 3

  const result: LuTocItem[] = []
  for (const item of items) {
    if (!item || !item.id) {
      continue
    }
    if ('text' in item) {
      const depth = Number.isFinite(item.depth) ? item.depth : 2
      if (!item.text || depth < minDepth || depth > maxDepth) {
        continue
      }
      result.push({
        id: item.id,
        title: item.text,
        level: depth >= 3 ? 3 : 2,
      })
      continue
    }
    const level = item.level ?? 2
    if (!item.title || level < minDepth || level > maxDepth) {
      continue
    }
    result.push({
      id: item.id,
      title: item.title,
      level: level >= 3 ? 3 : 2,
    })
  }
  return result
}

export interface LuTocHeadingPosition {
  id: string
  top: number
}

export interface LuTocResolveContext {
  scrollY: number
  viewportHeight: number
  docHeight: number
  threshold: number
}

export interface LuTocScrollSpyOptions {
  /** Viewport Y threshold (px) below which a heading becomes active. Default: 100. */
  activeOffset?: number
  /** Sync URL hash via history.replaceState while scrolling. Default: true. */
  syncHash?: boolean
  /** CSS selector for the scrollable desktop TOC inner container. Default: '.lu-toc-scroll'. */
  scrollContainerSelector?: string
}

const BOUND_ATTR = 'data-lu-toc-bound'

/**
 * Safely decode a URL hash fragment (with or without leading `#`).
 * Falls back to the raw string when percent-encoding is malformed.
 */
export function decodeTocHashId(hash: string): string {
  const raw = hash.replace(/^#/, '')
  if (!raw) {
    return ''
  }
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/**
 * Pure helper to determine which heading id should be active for the current scroll state.
 * `top` is each heading's `getBoundingClientRect().top` relative to the viewport.
 */
export function resolveActiveTocId(
  headings: readonly LuTocHeadingPosition[],
  ctx: LuTocResolveContext,
): string {
  if (headings.length === 0) {
    return ''
  }

  if (ctx.scrollY <= 8) {
    return headings[0].id
  }

  const nearBottom = ctx.scrollY + ctx.viewportHeight >= ctx.docHeight - 4
  if (nearBottom) {
    return headings[headings.length - 1].id
  }

  let activeId = headings[0].id
  for (const heading of headings) {
    if (heading.top <= ctx.threshold) {
      activeId = heading.id
    } else {
      break
    }
  }
  return activeId
}

/**
 * Compute scrollTop adjustment so an active link remains comfortably visible inside a scroll box.
 */
export function resolveScrollContainerDelta(
  boxTop: number,
  boxBottom: number,
  linkTop: number,
  linkBottom: number,
  padding = 12,
): number {
  const safePad = Math.max(0, Math.min(padding, (boxBottom - boxTop) * 0.25))
  if (linkTop < boxTop + safePad) {
    return linkTop - (boxTop + safePad)
  }
  if (linkBottom > boxBottom - safePad) {
    return linkBottom - (boxBottom - safePad)
  }
  return 0
}

/**
 * Pure imperative scroll-spy binder for LuToc (no `ref`, not prefixed with `use*`).
 * Tracks active heading on scroll, syncs URL hash, keeps long TOC scrolled into view,
 * and collapses the mobile `<details>` menu after link selection.
 */
export function bindLuTocScrollSpy(
  root: HTMLElement,
  options: LuTocScrollSpyOptions = {},
): () => void {
  if (typeof window === 'undefined' || root.getAttribute(BOUND_ATTR) === 'true') {
    return () => {}
  }

  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[data-lu-toc-id]'))
  if (links.length === 0) {
    return () => {}
  }

  root.setAttribute(BOUND_ATTR, 'true')

  const activeOffset =
    options.activeOffset !== undefined && Number.isFinite(options.activeOffset)
      ? options.activeOffset
      : 100
  const syncHash = options.syncHash !== false
  const scrollBoxSelector = options.scrollContainerSelector ?? '.lu-toc-scroll'
  const scrollBox = root.querySelector<HTMLElement>(scrollBoxSelector)

  const uniqueIds: string[] = []
  const linkGroups = new Map<string, HTMLAnchorElement[]>()
  for (const link of links) {
    const id = link.dataset.luTocId
    if (!id) {
      continue
    }
    const existing = linkGroups.get(id)
    if (existing) {
      existing.push(link)
    } else {
      uniqueIds.push(id)
      linkGroups.set(id, [link])
    }
  }

  if (uniqueIds.length === 0) {
    root.removeAttribute(BOUND_ATTR)
    return () => {}
  }

  let currentId = ''
  let rafId = 0
  let clickLockUntil = 0

  function ensureActiveVisible(id: string) {
    if (!scrollBox || scrollBox.scrollHeight <= scrollBox.clientHeight) {
      return
    }
    const group = linkGroups.get(id)
    const activeLink = group?.find((el) => scrollBox.contains(el))
    if (!activeLink) {
      return
    }
    const boxRect = scrollBox.getBoundingClientRect()
    const linkRect = activeLink.getBoundingClientRect()
    const delta = resolveScrollContainerDelta(
      boxRect.top,
      boxRect.bottom,
      linkRect.top,
      linkRect.bottom,
      24,
    )
    if (delta === 0) {
      return
    }
    const nextTop = Math.max(
      0,
      Math.min(scrollBox.scrollHeight - scrollBox.clientHeight, scrollBox.scrollTop + delta),
    )
    if (typeof scrollBox.scrollTo === 'function') {
      scrollBox.scrollTo({ top: nextTop, behavior: 'smooth' })
    } else {
      scrollBox.scrollTop = nextTop
    }
  }

  function updateHash(id: string, isInitial: boolean) {
    if (
      !syncHash ||
      isInitial ||
      !window.history ||
      typeof window.history.replaceState !== 'function'
    ) {
      return
    }
    const isTopFirst = window.scrollY <= 8 && id === uniqueIds[0]
    if (isTopFirst && !window.location.hash) {
      return
    }
    const targetHash = `#${encodeURIComponent(id)}`
    if (decodeTocHashId(window.location.hash) === id) {
      return
    }
    try {
      window.history.replaceState(null, '', targetHash)
    } catch {
      // Ignore SecurityError in restricted environments (e.g. sandboxed iframes).
    }
  }

  function setActive(
    id: string,
    opts: { scrollIntoView?: boolean; updateUrl?: boolean; initial?: boolean } = {},
  ) {
    if (!id || id === currentId) {
      return
    }
    currentId = id
    for (const link of links) {
      const isMatch = link.dataset.luTocId === id
      link.classList.toggle('lu-toc-link--active', isMatch)
      if (isMatch) {
        link.setAttribute('aria-current', 'location')
      } else {
        link.removeAttribute('aria-current')
      }
    }
    if (opts.scrollIntoView !== false) {
      ensureActiveVisible(id)
    }
    if (opts.updateUrl) {
      updateHash(id, Boolean(opts.initial))
    }
  }

  function collectPositions(): LuTocHeadingPosition[] {
    const positions: LuTocHeadingPosition[] = []
    for (const id of uniqueIds) {
      const target = document.getElementById(id)
      if (target) {
        positions.push({ id, top: target.getBoundingClientRect().top })
      }
    }
    return positions
  }

  function syncFromScroll(isInitial = false) {
    rafId = 0
    if (!root.isConnected) {
      cleanup()
      return
    }
    if (!isInitial && Date.now() < clickLockUntil) {
      return
    }
    const positions = collectPositions()
    const nextId = resolveActiveTocId(positions, {
      scrollY: window.scrollY,
      viewportHeight: window.innerHeight,
      docHeight: document.documentElement.scrollHeight,
      threshold: activeOffset,
    })
    if (nextId) {
      setActive(nextId, { scrollIntoView: true, updateUrl: !isInitial, initial: isInitial })
    }
  }

  function scheduleSync() {
    if (Date.now() < clickLockUntil || rafId) {
      return
    }
    rafId = window.requestAnimationFrame(() => syncFromScroll(false))
  }

  function syncFromHash() {
    const hashId = decodeTocHashId(window.location.hash)
    if (hashId && linkGroups.has(hashId)) {
      clickLockUntil = Date.now() + 250
      setActive(hashId, { scrollIntoView: true, updateUrl: false })
    } else {
      syncFromScroll(true)
    }
  }

  function onTocClick(event: Event) {
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
      'a[data-lu-toc-id]',
    )
    const id = link?.dataset.luTocId
    if (!id || !linkGroups.has(id)) {
      return
    }
    clickLockUntil = Date.now() + 250
    setActive(id, { scrollIntoView: true, updateUrl: false })
    const details = link.closest<HTMLDetailsElement>('details.lu-toc-mobile')
    if (details) {
      details.open = false
    }
  }

  function cleanup() {
    window.removeEventListener('scroll', scheduleSync)
    window.removeEventListener('resize', scheduleSync)
    window.removeEventListener('hashchange', syncFromHash)
    root.removeEventListener('click', onTocClick)
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    root.removeAttribute(BOUND_ATTR)
  }

  window.addEventListener('scroll', scheduleSync, { passive: true })
  window.addEventListener('resize', scheduleSync, { passive: true })
  window.addEventListener('hashchange', syncFromHash)
  root.addEventListener('click', onTocClick)

  syncFromHash()
  return cleanup
}
