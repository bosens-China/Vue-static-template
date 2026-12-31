import type { DocTable } from '@/data/doc-types'
import { renderInlineMarkdown, type InlineMarkdownOptions } from '@/utils/markdown-inline'

export interface ResolvedEditorialTable {
  headers: string[]
  rows: string[][]
  hasTypeCol: boolean
}

const TYPE_HEADER_RE = /类型|默认|示例|错误码|级别|type|default|example|code|level/i

export function resolveEditorialTable(
  table: DocTable,
  mdOptions?: InlineMarkdownOptions,
): ResolvedEditorialTable {
  const rows = table.rows.map((row) => row.map((cell) => renderInlineMarkdown(cell, mdOptions)))
  const hasTypeCol = table.headers.length >= 3 && TYPE_HEADER_RE.test(table.headers[1] ?? '')

  return {
    headers: table.headers,
    rows,
    hasTypeCol,
  }
}
