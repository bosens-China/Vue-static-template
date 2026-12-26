import { copyText } from './clipboard.js'
import { showLightTip } from './light-tip.js'

const COPY_BTN_SELECTOR = 'button[data-lu-copy], button[data-md-copy]'
const LIGHTBOX_ID = 'lu-prose-lightbox'
const SKIP_WRAP_SELECTOR =
  '.lu-code-wrap, .md-code-wrap, .lu-code-body, .lu-code-block, .demo-box-code'

let lightboxPressOnBackdrop = false
let lastZoomTrigger: HTMLElement | null = null

function updateCopyLabel(btn: HTMLButtonElement, text: string): void {
  const label = btn.querySelector('.md-code-copy-label, .lu-code-copy-label')
  if (label) {
    label.textContent = text
  } else {
    btn.textContent = text
  }
}

function decoratePlainCodeBlocks(root: HTMLElement | Document): void {
  if (typeof document === 'undefined' || typeof root.querySelectorAll !== 'function') {
    return
  }
  const pres = root.querySelectorAll('pre')
  for (const pre of pres) {
    if (pre.closest?.(SKIP_WRAP_SELECTOR)) {
      continue
    }
    const parent = pre.parentNode
    if (!parent || typeof document.createElement !== 'function') {
      continue
    }
    const wrap = document.createElement('div')
    wrap.className = 'lu-code-wrap'
    parent.insertBefore(wrap, pre)
    wrap.appendChild(pre)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'lu-code-copy'
    btn.setAttribute('data-lu-copy', 'true')
    btn.setAttribute('aria-label', '复制代码')

    const label = document.createElement('span')
    label.className = 'lu-code-copy-label'
    label.textContent = '复制'
    btn.appendChild(label)
    wrap.appendChild(btn)
  }
}

/**
 * Delegated one-click copy enhancer for `<pre>` code blocks inside Markdown prose.
 * Pure imperative (zero Vue reactivity, safe for 0 B JS pruning).
 * Automatically wraps bare `<pre>` blocks lacking a copy button and skips `LuCodeBlock`.
 */
export function initProseCodeCopy(root: HTMLElement | Document): () => void {
  if (typeof document === 'undefined' || !root || typeof root.addEventListener !== 'function') {
    return () => {}
  }

  decoratePlainCodeBlocks(root)

  const handleClick = async (event: Event) => {
    const target = event.target as HTMLElement | null
    const btn = target?.closest?.<HTMLButtonElement>(COPY_BTN_SELECTOR)
    if (!btn) {
      return
    }
    const wrap = btn.closest('.lu-code-wrap, .md-code-wrap')
    const codeText =
      wrap?.querySelector('pre code')?.textContent ?? wrap?.querySelector('pre')?.textContent ?? ''
    if (!codeText) {
      return
    }

    const ok = await copyText(codeText)
    if (!ok) {
      showLightTip('复制失败，请手动复制', 'danger')
      return
    }

    const prevText =
      btn.dataset.originalLabel ??
      (btn.querySelector('.md-code-copy-label, .lu-code-copy-label')?.textContent ||
        btn.textContent ||
        '复制')
    btn.dataset.originalLabel = prevText
    btn.dataset.copied = 'true'
    updateCopyLabel(btn, '✓ 已复制')
    showLightTip('代码已复制到剪贴板', 'success')

    const prevTimer = Number(btn.dataset.timerId || 0)
    if (prevTimer && typeof window !== 'undefined') {
      window.clearTimeout(prevTimer)
    }
    if (typeof window !== 'undefined') {
      const nextTimer = window.setTimeout(() => {
        delete btn.dataset.copied
        updateCopyLabel(btn, btn.dataset.originalLabel || '复制')
        delete btn.dataset.timerId
      }, 1600)
      btn.dataset.timerId = String(nextTimer)
    }
  }

  root.addEventListener('click', handleClick)
  return () => {
    root.removeEventListener('click', handleClick)
  }
}

function ensureLightbox(): HTMLDialogElement | null {
  if (typeof document === 'undefined' || !document.body) {
    return null
  }
  const existing = document.getElementById(LIGHTBOX_ID) as HTMLDialogElement | null
  if (existing) {
    return existing
  }

  const dialog = document.createElement('dialog')
  dialog.id = LIGHTBOX_ID
  dialog.className = 'lu-lightbox'
  dialog.setAttribute('aria-label', '图片预览')

  const figure = document.createElement('figure')
  figure.className = 'lu-lightbox-figure'

  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'lu-lightbox-close'
  closeBtn.setAttribute('aria-label', '关闭图片预览')
  closeBtn.textContent = '×'

  const img = document.createElement('img')
  img.className = 'lu-lightbox-img'
  img.setAttribute('alt', '')

  const caption = document.createElement('figcaption')
  caption.className = 'lu-lightbox-caption'

  figure.appendChild(img)
  figure.appendChild(caption)
  dialog.appendChild(closeBtn)
  dialog.appendChild(figure)

  closeBtn.addEventListener('click', () => {
    dialog.close()
  })
  dialog.addEventListener('pointerdown', (event: Event) => {
    lightboxPressOnBackdrop = event.target === dialog
  })
  dialog.addEventListener('click', (event: Event) => {
    const shouldClose = lightboxPressOnBackdrop && event.target === dialog
    lightboxPressOnBackdrop = false
    if (shouldClose) {
      dialog.close()
    }
  })
  dialog.addEventListener('close', () => {
    lightboxPressOnBackdrop = false
    const trigger = lastZoomTrigger
    lastZoomTrigger = null
    if (trigger && typeof trigger.focus === 'function') {
      try {
        trigger.focus({ preventScroll: true })
      } catch {
        // ignore focus errors
      }
    }
  })

  document.body.appendChild(dialog)
  return dialog
}

function resolveImageCaption(img: HTMLImageElement): string {
  const custom = img.dataset?.caption?.trim()
  if (custom) {
    return custom
  }
  const figCaption = img.closest?.('figure')?.querySelector?.('figcaption')?.textContent?.trim()
  if (figCaption) {
    return figCaption
  }
  return (img.getAttribute?.('alt') ?? img.alt ?? '').trim()
}

/**
 * Delegated native `<dialog>` Top Layer lightbox enhancer for `<img>` inside Markdown prose.
 * Pure imperative (zero Vue reactivity, safe for 0 B JS pruning).
 */
export function initProseImageZoom(root: HTMLElement | Document): () => void {
  if (typeof document === 'undefined' || !root || typeof root.addEventListener !== 'function') {
    return () => {}
  }

  if (typeof root.querySelectorAll === 'function') {
    for (const img of root.querySelectorAll('img')) {
      if (img.hasAttribute?.('data-no-zoom')) {
        continue
      }
      img.setAttribute?.('data-lu-zoomable', 'true')
    }
  }

  const handleClick = (event: Event) => {
    const target = event.target as HTMLElement | null
    if (!target || target.tagName?.toUpperCase() !== 'IMG') {
      return
    }
    const img = target as HTMLImageElement
    if (img.hasAttribute?.('data-no-zoom') || img.closest?.(`#${LIGHTBOX_ID}`)) {
      return
    }
    const anchor = img.closest?.('a[href]')
    if (anchor && !img.hasAttribute?.('data-zoom')) {
      return
    }
    const src = img.currentSrc || img.getAttribute?.('src') || img.src
    if (!src) {
      return
    }

    const dialog = ensureLightbox()
    if (!dialog) {
      return
    }

    const modalImg = dialog.querySelector('.lu-lightbox-img') as HTMLImageElement | null
    const modalCaption = dialog.querySelector('.lu-lightbox-caption') as HTMLElement | null
    const text = resolveImageCaption(img)

    if (modalImg) {
      modalImg.src = src
      modalImg.alt = text || img.alt || ''
    }
    if (modalCaption) {
      modalCaption.textContent = text
      modalCaption.hidden = !text
    }

    lastZoomTrigger = img
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else {
      dialog.setAttribute('open', '')
    }
  }

  root.addEventListener('click', handleClick)
  return () => {
    root.removeEventListener('click', handleClick)
  }
}
