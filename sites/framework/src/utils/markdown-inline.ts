export function stripInlineMarkdown(text: string): string {
  const codeTokens: string[] = []
  const withPlaceholders = text.replace(/`([^`]+)`/g, (_match, inner: string) => {
    codeTokens.push(inner)
    return `\0CODE_${codeTokens.length - 1}\0`
  })
  return withPlaceholders
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface InlineMarkdownOptions {
  rewriteHref?: (href: string) => string
}

/** Build-time inline Markdown helper (`code`, **bold**, and [label](href)) for static docs rendering (0 B JS). */
export function renderInlineMarkdown(text: string, options?: InlineMarkdownOptions): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  const codeTokens: string[] = []
  const withCodePlaceholders = escaped.replace(/`([^`]+)`/g, (_match, inner: string) => {
    codeTokens.push(`<code class="fw-inline-code">${inner}</code>`)
    return `\0CODE_${codeTokens.length - 1}\0`
  })
  const linkOpenTokens: string[] = []
  const withLinks = withCodePlaceholders.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_match, label: string, rawHref: string) => {
      if (rawHref.includes('\0') || !/^(?:https?:\/\/|\/(?!\/)|\.{1,2}\/|#)/i.test(rawHref)) {
        return label
      }
      const resolvedHref = options?.rewriteHref ? options.rewriteHref(rawHref) : rawHref
      const external = /^https?:\/\//i.test(resolvedHref)
        ? ' target="_blank" rel="noopener noreferrer"'
        : ''
      linkOpenTokens.push(`<a class="fw-inline-link" href="${resolvedHref}"${external}>`)
      return `\0LINK_${linkOpenTokens.length - 1}\0${label}</a>`
    },
  )
  return withLinks
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="fw-strong">$1</strong>')
    .replace(/\0LINK_(\d+)\0/g, (_match, idx: string) => linkOpenTokens[Number(idx)] ?? '')
    .replace(/\0CODE_(\d+)\0/g, (_match, idx: string) => codeTokens[Number(idx)] ?? '')
}
