import { Parser } from 'htmlparser2'
import MagicString from 'magic-string'

const VUE_SPECIAL_ATTR_RE = /^(?:v-|[:@#.]|ref$|is$)/i
const VUE_SPECIAL_TAGS = new Set(['template', 'slot', 'component'])
const TEMPLATE_TAG_RE = /<!--[\s\S]*?-->|<(\/?)template(?=\s|>|\/)/gi

function findUnpairedTemplateTags(html: string): number[] {
  if (!/template/i.test(html)) return []
  const openStack: number[] = []
  const unpaired: number[] = []
  TEMPLATE_TAG_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TEMPLATE_TAG_RE.exec(html)) !== null) {
    const slash = match[1]
    if (slash === undefined) continue // HTML comment
    if (slash === '/') {
      if (openStack.length > 0) openStack.pop()
      else unpaired.push(match.index)
    } else {
      openStack.push(match.index)
    }
  }
  return [...unpaired, ...openStack]
}

interface AttrRange {
  name: string
  start: number
  end: number
}

interface ElementFrame {
  name: string
  lowerName: string
  openTagStart: number
  tagNameEnd: number
  closeTagStart: number
  hasVPre: boolean
  containsPlaceholder: boolean
  attrs: AttrRange[]
  parent: ElementFrame | null
}

/**
 * Make rendered Markdown prose HTML safe inside a Vue SFC `<template>` without extra wrapper tags:
 * - Elements whose subtree contains NO mapped component placeholder get `v-pre` stamped directly
 *   on their opening tag (so `{{ }}`, `@click`, `v-if`, and raw tags stay verbatim with 0 B JS).
 * - Elements whose subtree DOES contain a component placeholder stay active so Vue compiles the
 *   nested component; Vue directive / special template attributes (`v-*`, `:*`, `@*`, `#*`, `ref`,
 *   `is`) are stripped from those ancestors, special Vue tags (`template`, `slot`, `component`)
 *   are neutralized, non-placeholder child elements still receive `v-pre`, and bare text nodes
 *   containing `{{` are escaped to `&#123;&#123;`.
 * - Any unpaired `</template>` or unclosed `<template>` in prose is escaped so it cannot break
 *   the outer `<template>...</template>` of the virtual SFC.
 * @internal
 */
export function stampVPreOnProseHtml(html: string, placeholderPrefix?: string): string {
  if (!html) return html
  const s = new MagicString(html)
  const hasPlaceholders = Boolean(placeholderPrefix && html.includes(placeholderPrefix))
  let parserRef!: Parser
  let currentFrame: ElementFrame | null = null
  const pendingTags: ElementFrame[] = []
  const framesToStamp: ElementFrame[] = []
  const allFrames: ElementFrame[] = []
  const textNodes: Array<{ frame: ElementFrame; start: number; end: number }> = []
  const templateOpenStack: ElementFrame[] = []

  const escapeTextAt = (start: number, end: number) => {
    const raw = html.slice(start, end)
    if (raw.includes('{{')) {
      s.overwrite(start, end, raw.replace(/\{\{/g, '&#123;&#123;'))
    }
  }

  const markPlaceholderUpwards = () => {
    let f = currentFrame
    while (f) {
      if (f.containsPlaceholder) break
      f.containsPlaceholder = true
      f = f.parent
    }
  }

  const parser = new Parser(
    {
      onparserinit(instance) {
        parserRef = instance
      },
      onopentagname(name) {
        const lowerName = name.toLowerCase()
        const frame: ElementFrame = {
          name,
          lowerName,
          openTagStart: parserRef.startIndex,
          tagNameEnd: parserRef.startIndex + 1 + name.length,
          closeTagStart: -1,
          hasVPre: false,
          containsPlaceholder: false,
          attrs: [],
          parent: currentFrame,
        }
        pendingTags.push(frame)
        if (lowerName === 'template') templateOpenStack.push(frame)
        currentFrame = frame
      },
      onattribute(name) {
        if (!currentFrame) return
        if (name.toLowerCase() === 'v-pre') currentFrame.hasVPre = true
        currentFrame.attrs.push({
          name,
          start: parserRef.startIndex,
          end: parserRef.endIndex,
        })
      },
      oncomment(data) {
        if (hasPlaceholders && placeholderPrefix && data.startsWith(placeholderPrefix)) {
          markPlaceholderUpwards()
        }
      },
      ontext() {
        const start = parserRef.startIndex
        const end = parserRef.endIndex + 1
        if (!currentFrame) {
          escapeTextAt(start, end)
        } else if (hasPlaceholders) {
          textNodes.push({ frame: currentFrame, start, end })
        }
      },
      onclosetag(name, isImplied) {
        const lowerName = name.toLowerCase()
        if (lowerName === 'template' && !isImplied && templateOpenStack.length > 0) {
          if (currentFrame?.lowerName === 'template') templateOpenStack.pop()
        }
        const frame = pendingTags.pop()
        if (!frame) return
        if (!isImplied && parserRef.startIndex > frame.openTagStart) {
          frame.closeTagStart = parserRef.startIndex
        }
        currentFrame = frame.parent
        if (!hasPlaceholders && !frame.containsPlaceholder && !frame.hasVPre) {
          framesToStamp.push(frame)
        }
        if (hasPlaceholders) {
          allFrames.push(frame)
        }
      },
    },
    { lowerCaseTags: false, recognizeSelfClosing: true, decodeEntities: false },
  )

  parser.end(html)

  // Neutralize unpaired `</template>` (silently dropped by htmlparser2) and unclosed `<template>`
  // anywhere in prose (skipping HTML comments) so they never break the outer SFC `<template>`.
  const escapedOpenStarts = new Set<number>()
  for (const pos of findUnpairedTemplateTags(html)) {
    escapedOpenStarts.add(pos)
    if (html[pos] === '<') s.overwrite(pos, pos + 1, '&lt;')
  }
  for (const unclosed of templateOpenStack) {
    if (escapedOpenStarts.has(unclosed.openTagStart)) continue
    escapedOpenStarts.add(unclosed.openTagStart)
    if (html[unclosed.openTagStart] === '<') {
      s.overwrite(unclosed.openTagStart, unclosed.openTagStart + 1, '&lt;')
    }
  }

  if (hasPlaceholders) {
    for (const frame of allFrames) {
      if (frame.containsPlaceholder) {
        if (VUE_SPECIAL_TAGS.has(frame.lowerName)) {
          if (!escapedOpenStarts.has(frame.openTagStart) && html[frame.openTagStart] === '<') {
            s.overwrite(frame.openTagStart, frame.openTagStart + 1, '&lt;')
          }
          if (frame.closeTagStart !== -1 && html[frame.closeTagStart] === '<') {
            s.overwrite(frame.closeTagStart, frame.closeTagStart + 1, '&lt;')
          }
        } else {
          for (const attr of frame.attrs) {
            if (VUE_SPECIAL_ATTR_RE.test(attr.name)) {
              s.remove(attr.start, attr.end)
            }
          }
        }
        continue
      }
      if (frame.parent && !frame.parent.containsPlaceholder) continue
      if (!frame.hasVPre && !escapedOpenStarts.has(frame.openTagStart)) {
        s.appendLeft(frame.tagNameEnd, ' v-pre')
      }
    }
    for (const node of textNodes) {
      if (node.frame.containsPlaceholder) {
        escapeTextAt(node.start, node.end)
      }
    }
  } else {
    for (const frame of framesToStamp) {
      if (!frame.parent && !escapedOpenStarts.has(frame.openTagStart)) {
        s.appendLeft(frame.tagNameEnd, ' v-pre')
      }
    }
  }

  return s.toString()
}
