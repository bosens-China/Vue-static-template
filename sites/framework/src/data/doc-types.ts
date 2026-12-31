export interface DocCodeBlock {
  lang: string
  title?: string
  content: string
}

export interface DocTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'warning' | 'destructive'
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
  display?: 'table' | 'rows'
}

export interface DocSection {
  id: string
  heading: string
  badge?: string
  signature?: DocCodeBlock
  paragraphs: string[]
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
  title: string
  navTitle?: string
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
    group.items.push({ slug: entry.slug, label: entry.navTitle ?? entry.title })
  }
  return groups
}
