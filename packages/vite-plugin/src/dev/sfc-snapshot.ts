import { Parser } from 'htmlparser2'

export interface SfcBlockSnapshot {
  nonStyleKey: string
  styleKey: string
}

/**
 * Extract top-level SFC descriptor block signatures (`<script>`/`<template>`/custom vs `<style>`)
 * so Vite `handleHotUpdate` can classify `<template>`/`<script>` edits in O(1) without speculative
 * page recompilations, and recompile only affected visited routes on pure `<style>` edits.
 */
export function extractSfcBlockSnapshot(source: string): SfcBlockSnapshot {
  const nonStyleParts: string[] = []
  const styleParts: string[] = []
  let depth = 0
  let topBlock: { tag: string; openTagRaw: string; contentStart: number } | null = null

  const parser: Parser = new Parser(
    {
      onopentag(name) {
        if (depth === 0) {
          topBlock = {
            tag: name.toLowerCase(),
            openTagRaw: source.slice(parser.startIndex, parser.endIndex + 1),
            contentStart: parser.endIndex + 1,
          }
        }
        depth++
      },
      onclosetag(_name, isImplied) {
        depth = Math.max(0, depth - 1)
        if (depth === 0 && topBlock !== null) {
          const contentEnd = isImplied ? source.length : parser.startIndex
          const entry = `${topBlock.openTagRaw}\0${source.slice(topBlock.contentStart, contentEnd)}`
          if (topBlock.tag === 'style') {
            styleParts.push(entry)
          } else {
            nonStyleParts.push(entry)
          }
          topBlock = null
        }
      },
    },
    { lowerCaseTags: true, recognizeSelfClosing: true },
  )
  parser.write(source)
  parser.end()

  return {
    nonStyleKey: nonStyleParts.join('\n\0\n'),
    styleKey: styleParts.join('\n\0\n'),
  }
}
