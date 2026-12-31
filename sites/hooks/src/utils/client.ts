export function toggleSiteTheme(): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const nextDark = !root.classList.contains('dark')
  root.classList.toggle('dark', nextDark)
  root.dataset.theme = nextDark ? 'dark' : 'light'
  try {
    localStorage.setItem('lu-theme', nextDark ? 'dark' : 'light')
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

const copyTimers = new WeakMap<HTMLElement, number>()

export async function copyCodeFromButton(event: Event): Promise<void> {
  const btn = event.currentTarget
  if (!(btn instanceof HTMLElement)) return
  const codeEl = btn.closest('.hk-code')?.querySelector('code')
  const text = codeEl?.textContent ?? ''
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  btn.dataset.copied = 'true'
  const prevTimer = copyTimers.get(btn)
  if (prevTimer !== undefined) window.clearTimeout(prevTimer)
  const timer = window.setTimeout(() => {
    delete btn.dataset.copied
    copyTimers.delete(btn)
  }, 1600)
  copyTimers.set(btn, timer)
}

export function scrollToPageTop(): void {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}
