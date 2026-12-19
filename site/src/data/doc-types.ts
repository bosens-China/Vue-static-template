export type DocDiagramId =
  | 'package-layers'
  | 'compile-pipeline'
  | 'layout-a-tree'
  | 'reactivity-modes'
  | 'css-cascade'
  | 'nested-layouts'
  | 'islands-architecture'
  | 'runtime-adapters'

export type DocTone = 'primary' | 'info' | 'warning' | 'danger' | 'neutral'

export interface DocCodeBlock {
  lang: string
  title?: string
  content: string
}

export interface DocTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'destructive'
}

export interface DocCardItem {
  icon: string
  title: string
  badge?: string
  tone?: DocTone
  description: string
  href?: string
  hrefLabel?: string
}

export interface DocCardsBlock {
  columns?: 2 | 3
  items: DocCardItem[]
}

export interface DocStepItem {
  title: string
  badge?: string
  description: string
}

export interface DocCompareColumn {
  title: string
  badge?: string
  tone: 'positive' | 'negative'
  items: string[]
}

export interface DocCompareBlock {
  left: DocCompareColumn
  right: DocCompareColumn
}

export interface DocDemoConfig {
  id: string
  title: string
  description: string
  badge?: string
  sourcePath: string
  compileProps?: Record<string, unknown>
  defaultExpanded?: boolean
}

export interface DocTable {
  headers: string[]
  rows: string[][]
}

export interface DocSection {
  id: string
  heading: string
  badge?: string
  signature?: DocCodeBlock
  paragraphs: string[]
  diagram?: DocDiagramId
  cards?: DocCardsBlock
  steps?: DocStepItem[]
  compare?: DocCompareBlock
  bullets?: string[]
  tip?: DocTip
  code?: DocCodeBlock
  codes?: DocCodeBlock[]
  table?: DocTable
  demo?: DocDemoConfig
}

export interface DocEntry {
  slug: string
  group: string
  badgeClass: string
  title: string
  summary: string
  sections: DocSection[]
}

export interface NavGroup {
  title: string
  items: Array<{ slug: string; label: string }>
}

export function buildNavGroups(entries: readonly DocEntry[]): NavGroup[] {
  const groups: NavGroup[] = []
  const byTitle = new Map<string, NavGroup>()
  for (const entry of entries) {
    let group = byTitle.get(entry.group)
    if (!group) {
      group = { title: entry.group, items: [] }
      byTitle.set(entry.group, group)
      groups.push(group)
    }
    group.items.push({ slug: entry.slug, label: entry.title })
  }
  return groups
}
