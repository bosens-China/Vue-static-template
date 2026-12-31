import type { NavGroup } from '../doc-types.js'

export interface ApiCodeBlock {
  lang: string
  title?: string
  content: string
}

export interface ApiParamTable {
  heading?: string
  headers: string[]
  rows: string[][]
}

export interface ApiLinkItem {
  label: string
  /** Site-root relative path without leading slash, e.g. 'framework/docs/reactivity.html' or 'hooks/dom.html' */
  path: string
}

export interface ApiTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'destructive'
}

export interface ApiEntryItem {
  id: string
  name: string
  badge?: string
  summary: string
  signature?: ApiCodeBlock
  relatedTypes?: ApiCodeBlock
  details?: string[]
  tables?: ApiParamTable[]
  examples?: ApiCodeBlock[]
  tip?: ApiTip
  seeAlso?: ApiLinkItem[]
  keywords?: string
}

export interface ApiPageDoc {
  slug: string
  group: string
  title: string
  summary: string
  importHint?: string
  items: ApiEntryItem[]
}

export interface ApiIndexLink {
  name: string
  badge?: string
  summary: string
  path: string
  keywords: string
}

export interface ApiIndexCategory {
  title: string
  description?: string
  items: ApiIndexLink[]
}

export interface ApiIndexGroup {
  group: string
  categories: ApiIndexCategory[]
}

export function buildApiNavGroups(pages: readonly ApiPageDoc[]): NavGroup[] {
  const groups: NavGroup[] = []
  const byTitle = new Map<string, NavGroup>()
  for (const page of pages) {
    let group = byTitle.get(page.group)
    if (!group) {
      group = { title: page.group, items: [] }
      byTitle.set(page.group, group)
      groups.push(group)
    }
    group.items.push({ slug: page.slug, label: page.title })
  }
  return groups
}
