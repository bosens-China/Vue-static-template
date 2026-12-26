/**
 * Pure imperative clipboard copy helper (zero Vue reactivity, safe for 0 B JS pruning).
 *
 * Uses the async Clipboard API when available and falls back to a hidden read-only
 * `<textarea>` with `document.execCommand('copy')` in restricted/legacy contexts.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) {
    return false
  }

  let ok = false
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(text)
      ok = true
    }
  } catch {
    ok = false
  }

  if (ok || typeof document === 'undefined' || !document.body) {
    return ok
  }

  const prevActive =
    typeof HTMLElement !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.setAttribute('aria-hidden', 'true')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '-9999px'
  area.style.opacity = '0'
  area.style.pointerEvents = 'none'

  document.body.appendChild(area)
  try {
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, area.value.length)
    ok = typeof document.execCommand === 'function' && document.execCommand('copy')
  } catch {
    ok = false
  } finally {
    document.body.removeChild(area)
    if (prevActive && typeof prevActive.focus === 'function') {
      try {
        prevActive.focus({ preventScroll: true })
      } catch {
        // ignore focus restoration failures
      }
    }
  }

  return ok
}
