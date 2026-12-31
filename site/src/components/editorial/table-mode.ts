import type { DocTable } from '@/data/doc-types'
import { renderInlineMarkdown, stripInlineMarkdown } from '@/data/llms'

export interface ResolvedDefField {
  label: string
  valueHtml: string
}

export interface ResolvedDefEntry {
  termHtml: string
  metaHtml?: string
  descHtml?: string
  fields: ResolvedDefField[]
}

export interface ResolvedEditorialTable {
  display: 'table' | 'rows'
  rowStyle: 'meta' | 'kv'
  headers: string[]
  rows: string[][]
  entries: ResolvedDefEntry[]
}

const META_HEADER_RE = /类型|默认|错误码|级别|type|default|code|level/i

function visualWidth(raw: string): number {
  const plain = stripInlineMarkdown(raw).trim()
  let width = 0
  for (const ch of plain) {
    width += ch.charCodeAt(0) > 0x7f ? 1.75 : 1
  }
  return width
}

export function resolveEditorialTable(table: DocTable): ResolvedEditorialTable {
  const colCount = table.headers.length
  let display: 'table' | 'rows'

  if (table.display) {
    display = table.display
  } else if (colCount <= 2) {
    display = 'table'
  } else if (colCount >= 4) {
    display = 'rows'
  } else {
    let maxRowWidth = 0
    let maxCellWidth = 0
    for (const row of table.rows) {
      let rowWidth = 0
      for (const cell of row) {
        const w = visualWidth(cell)
        rowWidth += w
        if (w > maxCellWidth) maxCellWidth = w
      }
      if (rowWidth > maxRowWidth) maxRowWidth = rowWidth
    }
    display = maxRowWidth <= 62 && maxCellWidth <= 36 ? 'table' : 'rows'
  }

  const rowStyle: 'meta' | 'kv' =
    colCount === 3 && META_HEADER_RE.test(table.headers[1] ?? '') ? 'meta' : 'kv'

  const rows = table.rows.map((row) => row.map(renderInlineMarkdown))
  const entries: ResolvedDefEntry[] =
    display === 'rows'
      ? rows.map((row) => {
          if (rowStyle === 'meta') {
            return {
              termHtml: row[0] ?? '',
              metaHtml: row[1] || undefined,
              descHtml: row[2] || undefined,
              fields: [],
            }
          }
          const fields: ResolvedDefField[] = []
          for (let i = 1; i < table.headers.length; i += 1) {
            const valueHtml = row[i]
            if (valueHtml) {
              fields.push({ label: table.headers[i] ?? '', valueHtml })
            }
          }
          return { termHtml: row[0] ?? '', fields }
        })
      : []

  return { display, rowStyle, headers: table.headers, rows, entries }
}
