import type { ApiCodeBlock, ApiPageDoc } from './types.js'

const SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'

function renderCodeBlock(block: ApiCodeBlock): string {
  return `${block.title ? `<!-- ${block.title} -->\n` : ''}\`\`\`${block.lang}\n${block.content}\n\`\`\``
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function renderApiPageMarkdown(page: ApiPageDoc, baseUrl = SITE_ORIGIN): string {
  const origin = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const parts: string[] = [`# ${page.title}`, `> ${page.summary}`]
  if (page.importHint) {
    parts.push(`\`\`\`ts\n${page.importHint}\n\`\`\``)
  }

  for (const item of page.items) {
    const blocks: string[] = [
      `## ${item.name}${item.badge ? `（${item.badge}）` : ''}`,
      item.summary,
    ]

    if (item.signature) {
      blocks.push(`### 类型\n\n${renderCodeBlock(item.signature)}`)
    }
    if (item.relatedTypes) {
      blocks.push(renderCodeBlock(item.relatedTypes))
    }
    if (item.details?.length) {
      blocks.push(`### 详细信息\n\n${item.details.map((line) => `- ${line}`).join('\n')}`)
    }
    if (item.tables?.length) {
      const tableParts: string[] = []
      for (const tbl of item.tables) {
        if (tbl.heading) tableParts.push(`#### ${tbl.heading}`)
        tableParts.push(
          [
            `| ${tbl.headers.map(escapeCell).join(' | ')} |`,
            `| ${tbl.headers.map(() => '---').join(' | ')} |`,
            ...tbl.rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`),
          ].join('\n'),
        )
      }
      blocks.push(`### 参数与选项\n\n${tableParts.join('\n\n')}`)
    }
    if (item.examples?.length) {
      blocks.push(`### 示例\n\n${item.examples.map(renderCodeBlock).join('\n\n')}`)
    }
    if (item.tip) {
      blocks.push(`> **${item.tip.title}**：${item.tip.body}`)
    }
    if (item.seeAlso?.length) {
      blocks.push(
        `### 参考\n\n${item.seeAlso
          .map((link) => `- [${link.label}](${origin}${link.path})`)
          .join('\n')}`,
      )
    }

    parts.push(blocks.join('\n\n'))
  }

  return `${parts.join('\n\n')}\n`
}

export function buildApiSearchText(page: ApiPageDoc, itemIndex: number): string {
  const item = page.items[itemIndex]
  if (!item) return ''
  const parts: string[] = [
    itemIndex === 0 ? page.summary : '',
    item.name,
    item.badge ?? '',
    item.summary,
    item.keywords ?? '',
    ...(item.details ?? []),
  ]
  if (item.tables) {
    for (const tbl of item.tables) {
      if (tbl.heading) parts.push(tbl.heading)
      for (const row of tbl.rows) parts.push(row.join(' '))
    }
  }
  if (item.tip) parts.push(`${item.tip.title} ${item.tip.body}`)
  return parts.filter(Boolean).join(' ')
}
