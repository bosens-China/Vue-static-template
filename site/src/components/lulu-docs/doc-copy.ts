/**
 * Lightweight browser clipboard & Markdown code block copy delegation.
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
  if (!btn) {
    return
  }
  const wrap = btn.closest('.md-code-wrap')
  const codeText = wrap?.querySelector('pre code')?.textContent ?? ''
  if (!codeText) {
    return
  }
  const ok = await copyTextToClipboard(codeText)
  const label = btn.querySelector('.md-code-copy-label')
  const idleText = btn.dataset.copyIdle || '复制'
  const doneText = btn.dataset.copyDone || '已复制'
  const failText = btn.dataset.copyFail || '复制失败'
  if (ok) {
    delete btn.dataset.copyFailed
    btn.dataset.copied = 'true'
    if (label) {
      label.textContent = doneText
    }
  } else {
    delete btn.dataset.copied
    btn.dataset.copyFailed = 'true'
    if (label) {
      label.textContent = failText
    }
  }
  const prevTimer = Number(btn.dataset.timerId || 0)
  if (prevTimer) {
    window.clearTimeout(prevTimer)
  }
  const nextTimer = window.setTimeout(() => {
    delete btn.dataset.copied
    delete btn.dataset.copyFailed
    if (label) {
      label.textContent = idleText
    }
    delete btn.dataset.timerId
  }, 1500)
  btn.dataset.timerId = String(nextTimer)
}
