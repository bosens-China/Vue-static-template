/**
 * Browser clipboard copy helper, localized Markdown code-block copy delegation,
 * scroll-to-top delegation, mobile drawer delegation, and TOC scroll-spy.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback to execCommand below when Clipboard API is unavailable or blocked.
    }
  }
  if (typeof document === 'undefined') {
    return false
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', 'true')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export async function handleMdCodeCopyClick(event: Event): Promise<void> {
  const target = event.target as HTMLElement | null
  const btn = target?.closest<HTMLButtonElement>('button[data-md-copy]')
  if (!btn) return
  const wrap = btn.closest('.md-code-wrap')
  const codeText = wrap?.querySelector('pre code')?.textContent ?? ''
  if (!codeText) return

  const ok = await copyTextToClipboard(codeText)
  const label = btn.querySelector('.md-code-copy-label')
  const isEn = typeof document !== 'undefined' && document.documentElement.lang.startsWith('en')
  const idleText = btn.dataset.copyIdle || (isEn ? 'Copy' : '复制')
  const doneText = btn.dataset.copyDone || (isEn ? 'Copied' : '已复制')
  const failText = btn.dataset.copyFail || (isEn ? 'Failed' : '复制失败')

  if (ok) {
    delete btn.dataset.copyFailed
    btn.dataset.copied = 'true'
    if (label) label.textContent = doneText
  } else {
    delete btn.dataset.copied
    btn.dataset.copyFailed = 'true'
    if (label) label.textContent = failText
  }

  const prevTimer = Number(btn.dataset.timerId || 0)
  if (prevTimer) window.clearTimeout(prevTimer)
  const nextTimer = window.setTimeout(() => {
    delete btn.dataset.copied
    delete btn.dataset.copyFailed
    if (label) label.textContent = idleText
    delete btn.dataset.timerId
  }, 1500)
  btn.dataset.timerId = String(nextTimer)
}

export async function handleInlineCopyClick(btn: HTMLButtonElement): Promise<void> {
  const text = btn.dataset.copyText ?? ''
  if (!text) return
  const ok = await copyTextToClipboard(text)
  const label = btn.querySelector<HTMLElement>('[data-copy-label]')
  const idleText = btn.dataset.copyIdle || 'Copy'
  const doneText = btn.dataset.copyDone || 'Copied'

  if (ok) {
    btn.dataset.copied = 'true'
    if (label) label.textContent = doneText
  }

  const prevTimer = Number(btn.dataset.timerId || 0)
  if (prevTimer) window.clearTimeout(prevTimer)
  const nextTimer = window.setTimeout(() => {
    delete btn.dataset.copied
    if (label) label.textContent = idleText
    delete btn.dataset.timerId
  }, 1500)
  btn.dataset.timerId = String(nextTimer)
}

function ensureDrawerNavCloned(drawer: HTMLDialogElement): void {
  const mount = drawer.querySelector<HTMLElement>('[data-lulu-drawer-nav]')
  if (!mount || mount.childElementCount > 0) return
  const sidebarMenu = document.querySelector<HTMLElement>('.lulu-sidebar .lu-menu')
  if (!sidebarMenu) return
  mount.appendChild(sidebarMenu.cloneNode(true))
}

export function initDocInteractions(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return

  const drawer = document.getElementById('lulu-mobile-drawer') as HTMLDialogElement | null

  document.addEventListener('click', (event: MouseEvent) => {
    const target = event.target as HTMLElement | null
    if (!target) return

    if (target.closest('[data-lulu-drawer-open]')) {
      if (drawer && !drawer.open) {
        ensureDrawerNavCloned(drawer)
        drawer.showModal()
        const active = drawer.querySelector<HTMLElement>('[aria-current="page"], .is-active')
        active?.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
      return
    }
    if (
      target.closest('[data-lulu-drawer-close]') ||
      (drawer && target === drawer) ||
      (drawer?.open && target.closest('#lulu-mobile-drawer a[href]'))
    ) {
      if (drawer?.open) drawer.close()
      return
    }
    const inlineCopyBtn = target.closest<HTMLButtonElement>('button[data-copy-text]')
    if (inlineCopyBtn) {
      void handleInlineCopyClick(inlineCopyBtn)
      return
    }
    if (target.closest('button[data-md-copy]')) {
      void handleMdCodeCopyClick(event)
      return
    }
    if (target.closest('button[data-scroll-top]')) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    }
  })

  const headings = Array.from(
    document.querySelectorAll<HTMLElement>('.lulu-doc-article h2[id], .lulu-doc-article h3[id]'),
  )
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.lulu-toc-link'))
  if (headings.length === 0 || tocLinks.length === 0) return

  const setActive = (id: string) => {
    for (const link of tocLinks) {
      link.classList.toggle('is-active', link.dataset.tocId === id)
    }
  }
  const updateActiveHeading = () => {
    if (window.scrollY <= 40) {
      setActive(headings[0]!.id)
      return
    }
    const nearBottom =
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24
    if (nearBottom) {
      setActive(headings[headings.length - 1]!.id)
      return
    }
    let current = headings[0]!.id
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= 112) {
        current = heading.id
      } else {
        break
      }
    }
    setActive(current)
  }

  let rafId = 0
  const onScroll = () => {
    if (rafId) return
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      updateActiveHeading()
    })
  }
  updateActiveHeading()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
}
