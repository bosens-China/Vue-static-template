export type LuLightTipVariant = 'default' | 'success' | 'danger' | 'loading'
export type LightTipType = LuLightTipVariant

const PORTAL_ID = 'lu-lighttip-global-portal'
let dismissTimer: number | undefined
let activeDismiss: (() => void) | null = null

function clearDismissTimer() {
  if (dismissTimer !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(dismissTimer)
    dismissTimer = undefined
  }
}

function getToneStyles(variant: LuLightTipVariant): { bg: string; color: string } {
  if (variant === 'success') {
    return { bg: 'var(--ui-green, #1cad70)', color: '#ffffff' }
  }
  if (variant === 'danger') {
    return { bg: 'var(--ui-red, #eb4646)', color: '#ffffff' }
  }
  if (variant === 'loading') {
    return { bg: 'var(--ui-blue, #2a80eb)', color: '#ffffff' }
  }
  return { bg: 'var(--ui-tip-bg, #18181b)', color: 'var(--ui-tip-text, #fafafa)' }
}

function ensurePortal(): HTMLDivElement | null {
  if (typeof document === 'undefined') {
    return null
  }
  let el = document.getElementById(PORTAL_ID) as HTMLDivElement | null
  if (!el) {
    el = document.createElement('div')
    el.id = PORTAL_ID
    el.setAttribute('popover', 'manual')
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    el.style.position = 'fixed'
    el.style.inset = 'auto'
    el.style.margin = '0'
    el.style.border = 'none'
    el.style.top = '22px'
    el.style.left = '50%'
    el.style.transform = 'translateX(-50%)'
    el.style.zIndex = 'calc(var(--ui-z-index, 100) + 1100)'
    el.style.display = 'none'
    el.style.alignItems = 'center'
    el.style.gap = '10px'
    el.style.maxWidth = 'calc(100vw - 32px)'
    el.style.padding = '10px 18px'
    el.style.borderRadius = 'var(--lu-light-tip-radius, var(--ui-radius, 4px))'
    el.style.fontSize = 'var(--ui-font, 14px)'
    el.style.fontWeight = '500'
    el.style.lineHeight = '1.45'
    el.style.boxShadow = 'var(--ui-shadow-md, 0 8px 24px rgba(15, 23, 42, 0.16))'
    el.style.cursor = 'pointer'
    el.addEventListener('click', () => {
      hideLightTip()
    })
    document.body.appendChild(el)
  }
  return el
}

/**
 * Dismiss the active global LightTip toast portal and clear any pending timer.
 */
export function hideLightTip(): void {
  clearDismissTimer()
  const portal = (
    typeof document !== 'undefined' ? document.getElementById(PORTAL_ID) : null
  ) as HTMLDivElement | null
  if (portal) {
    if (typeof portal.hidePopover === 'function') {
      try {
        portal.hidePopover()
      } catch {
        // ignore if popover is not currently open
      }
    }
    portal.style.display = 'none'
  }
  const onDismiss = activeDismiss
  activeDismiss = null
  onDismiss?.()
}

/**
 * Pure zero-Vue-reactivity imperative LightTip portal helper.
 * Uses native `popover="manual"` Top Layer when available (falling back to fixed
 * z-index positioning) so toasts always float above modal `<dialog>` backdrops.
 */
export function showLightTip(
  message: string,
  variant: LuLightTipVariant = 'default',
  duration = 2600,
  onDismiss?: () => void,
): void {
  if (activeDismiss && activeDismiss !== onDismiss) {
    const prevDismiss = activeDismiss
    activeDismiss = null
    prevDismiss()
  }
  activeDismiss = onDismiss ?? null

  const portal = ensurePortal()
  if (portal) {
    const tone = getToneStyles(variant)
    portal.setAttribute('role', variant === 'danger' ? 'alert' : 'status')
    portal.setAttribute('aria-live', variant === 'danger' ? 'assertive' : 'polite')
    portal.style.backgroundColor = tone.bg
    portal.style.color = tone.color
    portal.textContent = message
    portal.style.display = 'inline-flex'

    if (typeof portal.showPopover === 'function') {
      if (typeof portal.hidePopover === 'function') {
        try {
          portal.hidePopover()
        } catch {
          // ignore if not currently open
        }
      }
      try {
        portal.showPopover()
      } catch {
        // graceful fallback to fixed z-index positioning
      }
    }
  }

  clearDismissTimer()
  if (duration > 0 && typeof window !== 'undefined') {
    dismissTimer = window.setTimeout(() => {
      hideLightTip()
    }, duration)
  }
}
