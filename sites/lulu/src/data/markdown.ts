import MarkdownIt from 'markdown-it'
import { highlightCode } from '../utils/highlight.js'
import { highlightApiTables } from './api-table.js'
import type { RawDocChunk, TocItem } from './types.js'

interface PendingFenceBlock {
  readonly lang: string
  readonly label: string
  readonly code: string
}

const FILENAME_RE = /^[A-Za-z0-9_./@-]+\.[a-z0-9]+$/i

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function resolveFenceLabel(lang: string, rawMeta: string): string {
  const titleMatch = rawMeta.match(/(?:^|\s)(?:title=|\[)([^\s\]"]+)/)
  const candidate = (titleMatch?.[1] ?? rawMeta).replace(/^["']|["']$/g, '').trim()
  if (candidate && FILENAME_RE.test(candidate)) {
    return candidate
  }
  return lang || 'text'
}

export interface MarkdownRenderOptions {
  readonly slugger?: (raw: string, fallback?: string) => string
  readonly toc?: TocItem[]
  readonly locale?: 'zh' | 'en'
}

export function createSlugger(): (raw: string, fallback?: string) => string {
  const seen = new Map<string, number>()
  return (raw: string, fallback = 'section') => {
    const cleaned = raw
      .replace(/<[^>]+>/g, '')
      .replace(/`/g, '')
      .trim()
      .toLowerCase()
      .replace(/[^\u4e00-\u9fffa-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    const base = cleaned || fallback
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count === 0 ? base : `${base}-${count + 1}`
  }
}

const MD_COPY_ICON_SVG =
  '<svg class="md-code-copy-icon md-code-copy-icon--copy" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>'

const MD_CHECK_ICON_SVG =
  '<svg class="md-code-copy-icon md-code-copy-icon--check" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'

const stripInlineBackticks = (text: string): string => text.replace(/`([^`]+)`/g, '$1')

/**
 * Splits a Markdown document body into alternating Markdown prose chunks
 * and `:::demo <id> ... :::` interactive demo directives.
 */
export function parseMarkdownWithDemoDirectives(body: string): RawDocChunk[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  const chunks: RawDocChunk[] = []
  let mdBuffer: string[] = []
  let inFence = false

  const flushMd = () => {
    const content = mdBuffer.join('\n').trim()
    if (content.length > 0) {
      chunks.push({ kind: 'markdown', markdown: content })
    }
    mdBuffer = []
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      mdBuffer.push(line)
      continue
    }

    if (!inFence) {
      const openMatch = line.match(/^:::demo\s+([a-zA-Z0-9_-]+)(?:\s+(.*))?$/)
      if (openMatch) {
        flushMd()
        const demoId = openMatch[1]
        const inlineMeta = stripInlineBackticks((openMatch[2] ?? '').trim())
        let title = inlineMeta || demoId
        let description = ''
        let file = `./demos/${demoId}.vue`

        let j = i + 1
        while (j < lines.length && !/^\s*:::\s*$/.test(lines[j])) {
          const kv = lines[j].match(/^\s*([a-zA-Z]+)\s*:\s*(.*)$/)
          if (kv) {
            const key = kv[1].toLowerCase()
            const val = kv[2].trim()
            if (key === 'title') {
              title = stripInlineBackticks(val)
            } else if (key === 'description' || key === 'desc') {
              description = stripInlineBackticks(val)
            } else if (key === 'file' || key === 'src') {
              file = val
            }
          }
          j += 1
        }
        chunks.push({ kind: 'demo', demoId, title, description, file })
        i = j
        continue
      }
    }

    mdBuffer.push(line)
  }

  flushMd()
  return chunks
}

export async function highlightVueCode(code: string): Promise<string> {
  return highlightCode(code.trimEnd(), 'vue')
}

export async function renderMarkdownHtml(
  markdown: string,
  options: MarkdownRenderOptions = {},
): Promise<string> {
  const slugger = options.slugger ?? createSlugger()
  const toc = options.toc
  const pendingBlocks: PendingFenceBlock[] = []

  const md = new MarkdownIt({
    html: false,
    linkify: true,
    typographer: false,
  })

  const defaultHeadingOpen =
    md.renderer.rules.heading_open ??
    ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts))

  md.renderer.rules.heading_open = (tokens, idx, opts, env, self) => {
    const token = tokens[idx]
    if (token.tag === 'h2' || token.tag === 'h3') {
      const inlineToken = tokens[idx + 1]
      const rawTitle = inlineToken?.children
        ? inlineToken.children
            .filter((child) => child.type === 'text' || child.type === 'code_inline')
            .map((child) => child.content)
            .join('')
            .trim()
        : (inlineToken?.content ?? '').trim()
      if (rawTitle) {
        const id = slugger(rawTitle, token.tag)
        token.attrSet('id', id)
        if (toc) {
          toc.push({
            id,
            title: rawTitle,
            level: token.tag === 'h2' ? 2 : 3,
          })
        }
      }
    }
    return defaultHeadingOpen(tokens, idx, opts, env, self)
  }

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx]
    const infoParts = token.info.trim().split(/\s+/).filter(Boolean)
    const langToken = (infoParts[0] || 'vue').toLowerCase()
    const rawMeta = infoParts.slice(1).join(' ')
    const blockIdx = pendingBlocks.length
    pendingBlocks.push({
      lang: langToken,
      label: resolveFenceLabel(langToken, rawMeta),
      code: token.content.trimEnd(),
    })
    return `<!--LULU_FENCE_${blockIdx}-->`
  }

  md.renderer.rules.table_open = () => '<div class="md-table-wrap"><table class="md-table">'
  md.renderer.rules.table_close = () => '</table></div>'

  let html = md.render(markdown)

  if (pendingBlocks.length > 0) {
    const highlighted = await Promise.all(
      pendingBlocks.map((block) => highlightCode(block.code, block.lang)),
    )
    const isEn = options.locale === 'en'
    const copyAria = isEn ? 'Copy code' : '复制代码'
    const copyIdle = isEn ? 'Copy' : '复制'
    const copyDone = isEn ? 'Copied' : '已复制'
    const copyFail = isEn ? 'Failed' : '复制失败'
    html = html.replace(/<!--LULU_FENCE_(\d+)-->/g, (_match, rawIdx: string) => {
      const idx = Number(rawIdx)
      const block = pendingBlocks[idx]
      const codeHtml = highlighted[idx] ?? ''
      const labelHtml = escapeHtml(block?.label ?? 'text')
      return `<div class="md-code-wrap"><div class="md-code-head"><span class="md-code-lang">${labelHtml}</span><button type="button" class="md-code-copy" data-md-copy="true" data-copy-idle="${copyIdle}" data-copy-done="${copyDone}" data-copy-fail="${copyFail}" aria-label="${copyAria}">${MD_COPY_ICON_SVG}${MD_CHECK_ICON_SVG}<span class="md-code-copy-label">${copyIdle}</span></button></div>${codeHtml}</div>`
    })
  }

  return highlightApiTables(html)
}
