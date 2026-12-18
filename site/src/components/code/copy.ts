let initialized = false

function fallbackCopy(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
  }
}

function markCopied(button: HTMLButtonElement) {
  const prevTimer = Number(button.dataset.copyTimer ?? '0')
  if (prevTimer) window.clearTimeout(prevTimer)
  const label = button.querySelector<HTMLElement>('.copy-label')
  button.classList.add('is-copied')
  button.setAttribute('aria-label', '已复制')
  button.setAttribute('title', '已复制')
  if (label) label.textContent = '已复制'

  const timer = window.setTimeout(() => {
    button.classList.remove('is-copied')
    button.setAttribute('aria-label', '复制代码')
    button.setAttribute('title', '复制代码')
    if (label) label.textContent = '复制'
    delete button.dataset.copyTimer
  }, 1600)
  button.dataset.copyTimer = String(timer)
}

export function initCodeBlockCopy(): void {
  if (initialized || typeof document === 'undefined') return
  initialized = true

  document.addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const button = target.closest<HTMLButtonElement>('button[data-copy-code]')
    if (!button) return

    const container = button.closest('[data-code-block]')
    const source = container?.querySelector('[data-code-source]')
    const codeEl = source?.querySelector('code, pre') ?? source
    const text = codeEl?.textContent ?? ''
    if (!text) return

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => markCopied(button),
        () => {
          if (fallbackCopy(text)) markCopied(button)
        },
      )
      return
    }
    if (fallbackCopy(text)) markCopied(button)
  })
}
