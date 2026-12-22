import type { TextRange } from './text-utils.js'

export interface TagFixResult {
  range: TextRange
  replacement: string | null
  suggest?: Array<{
    desc: string
    range: TextRange
    replacement: string
  }>
}

function findScriptOpenTagBefore(source: string, nearOffset: number): TextRange | null {
  let searchFrom = nearOffset
  while (searchFrom >= 0) {
    const start = source.lastIndexOf('<script', searchFrom)
    if (start === -1) return null
    const nextChar = source[start + 7]
    if (nextChar !== undefined && !/[\s>]/.test(nextChar)) {
      searchFrom = start - 1
      continue
    }
    const end = findTagCloseOffset(source, start + 7)
    if (end === -1) return null
    return { start, end: end + 1 }
  }
  return null
}

function findTagCloseOffset(source: string, start: number): number {
  let i = start
  while (i < source.length) {
    const ch = source[i]
    if (ch === '"' || ch === "'") {
      const close = source.indexOf(ch, i + 1)
      if (close === -1) return -1
      i = close + 1
      continue
    }
    if (ch === '>') return i
    i++
  }
  return -1
}

export function buildScriptSetupLangFix(source: string, offset: number): TagFixResult {
  const tagRange = findScriptOpenTagBefore(source, offset)
  if (!tagRange) {
    return { range: { start: offset, end: offset + 1 }, replacement: null }
  }

  const tagText = source.slice(tagRange.start, tagRange.end)
  const hasSetup = /\bsetup(?=\s|=|>)/.test(tagText)
  if (!hasSetup) {
    return { range: tagRange, replacement: null }
  }

  const langMatch = /\blang\s*=\s*(?:(["'])(.*?)\1|([^\s>]+))/.exec(tagText)
  if (!langMatch) {
    const beforeClose = tagText.slice(0, -1).trimEnd()
    const insertStart = tagRange.start + beforeClose.length
    return {
      range: tagRange,
      replacement: `${source.slice(tagRange.start, insertStart)} lang="ts">`,
    }
  }

  const langValue = (langMatch[2] ?? langMatch[3] ?? '').toLowerCase()
  if (langValue === 'js') {
    const attrStart = tagRange.start + langMatch.index
    const attrEnd = attrStart + langMatch[0].length
    return {
      range: { start: attrStart, end: attrEnd },
      replacement: null,
      suggest: [
        {
          desc: 'Change script language from `lang="js"` to `lang="ts"`.',
          range: { start: attrStart, end: attrEnd },
          replacement: 'lang="ts"',
        },
      ],
    }
  }

  return { range: tagRange, replacement: null }
}

function readDirectiveRange(
  source: string,
  offset: number,
): { nameRange: TextRange; fullRange: TextRange } {
  let i = offset
  while (i < source.length && !/[\s=/>]/.test(source[i]!)) {
    i++
  }
  const nameRange: TextRange = { start: offset, end: i }

  let fullEnd = i
  while (fullEnd < source.length && (source[fullEnd] === ' ' || source[fullEnd] === '\t')) {
    fullEnd++
  }
  if (source[fullEnd] === '=') {
    fullEnd++
    while (fullEnd < source.length && (source[fullEnd] === ' ' || source[fullEnd] === '\t')) {
      fullEnd++
    }
    const q = source[fullEnd]
    if (q === '"' || q === "'") {
      const close = source.indexOf(q, fullEnd + 1)
      fullEnd = close === -1 ? source.length : close + 1
    } else {
      while (fullEnd < source.length && !/[\s/>]/.test(source[fullEnd]!)) {
        fullEnd++
      }
    }
  } else {
    fullEnd = i
  }

  return { nameRange, fullRange: { start: offset, end: fullEnd } }
}

export function buildLegacyDirectiveFix(
  source: string,
  offset: number,
  code: 'NO_V_BIND_ALIAS' | 'NO_V_ON_ALIAS' | 'NO_V_SLOT_ALIAS',
): TagFixResult {
  const { nameRange, fullRange } = readDirectiveRange(source, offset)
  const rawName = source.slice(nameRange.start, nameRange.end)

  if (code === 'NO_V_BIND_ALIAS' && rawName.startsWith('v-bind:')) {
    const arg = rawName.slice('v-bind:'.length)
    if (!arg || arg.startsWith('[')) {
      return { range: nameRange, replacement: null }
    }
    return { range: fullRange, replacement: `:${arg}${source.slice(nameRange.end, fullRange.end)}` }
  }

  if (code === 'NO_V_ON_ALIAS' && rawName.startsWith('v-on:')) {
    const arg = rawName.slice('v-on:'.length)
    if (!arg || arg.startsWith('[')) {
      return { range: nameRange, replacement: null }
    }
    return { range: fullRange, replacement: `@${arg}${source.slice(nameRange.end, fullRange.end)}` }
  }

  if (code === 'NO_V_SLOT_ALIAS') {
    if (rawName.startsWith('v-slot:')) {
      const arg = rawName.slice('v-slot:'.length)
      if (!arg || arg.startsWith('[')) {
        return { range: nameRange, replacement: null }
      }
      return {
        range: fullRange,
        replacement: `#${arg}${source.slice(nameRange.end, fullRange.end)}`,
      }
    }
    if (rawName === 'v-slot') {
      return {
        range: fullRange,
        replacement: `#default${source.slice(nameRange.end, fullRange.end)}`,
      }
    }
  }

  return { range: fullRange, replacement: null }
}

export function buildRemoveDirectiveSuggestion(
  source: string,
  offset: number,
  desc: string,
): TagFixResult {
  const { fullRange } = readDirectiveRange(source, offset)
  let removeStart = fullRange.start
  while (removeStart > 0 && (source[removeStart - 1] === ' ' || source[removeStart - 1] === '\t')) {
    removeStart--
  }
  return {
    range: fullRange,
    replacement: null,
    suggest: [
      {
        desc,
        range: { start: removeStart, end: fullRange.end },
        replacement: '',
      },
    ],
  }
}
