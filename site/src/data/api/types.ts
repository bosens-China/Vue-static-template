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
  /** Site-root relative path without leading slash, e.g. 'docs/reactivity.html' or 'api/sfc-macros.html#define-props' */
  path: string
}

export interface ApiTip {
  title: string
  body: string
  variant?: 'accent' | 'default' | 'destructive'
}

export interface ApiEntryItem {
  /** Stable URL anchor, e.g. 'ref', 'define-props', 'vue-static' */
  id: string
  /** Exact symbol title without backticks, e.g. 'ref()', 'defineProps<T>()' */
  name: string
  /** Short badge indicating phase or tier, e.g. '编译期' | 'Vue 全局宏' | '0 B / 信号内核' */
  badge?: string
  /** Concise 1-2 sentence dictionary definition shown directly below the heading */
  summary: string
  /** Pure TypeScript type signature */
  signature?: ApiCodeBlock
  /** Optional supporting interfaces/types rendered inside a native <details> fold (0 B JS) */
  relatedTypes?: ApiCodeBlock
  /** Scannable short detail bullets (supports inline `code`, **bold**, and [text](url)) */
  details?: string[]
  /** Single or grouped parameter/option tables */
  tables?: ApiParamTable[]
  /** Focused minimal examples */
  examples?: ApiCodeBlock[]
  /** Optional concise callout note or warning */
  tip?: ApiTip
  /** Clickable cross-references to guides, recipes, or related APIs */
  seeAlso?: ApiLinkItem[]
  /** Extra search terms for /api/ index filtering and command palette */
  keywords?: string
}

export interface ApiPageDoc {
  slug: string
  group: string
  title: string
  summary: string
  /** Optional concise import source hint shown in page header */
  importHint?: string
  items: ApiEntryItem[]
}

export interface ApiIndexLink {
  name: string
  badge?: string
  summary: string
  /** Site-root relative path without leading slash */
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
