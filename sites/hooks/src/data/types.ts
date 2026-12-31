export type Locale = 'zh' | 'en'

export type HooksCategoryId = 'guides' | 'state' | 'timing' | 'store' | 'dom'

export interface CodeBlock {
  lang: string
  title?: string
  content: string
}

export interface DocTable {
  headers: string[]
  rows: string[][]
  display?: 'table' | 'rows'
}

export interface DocTip {
  title: string
  body: string
  variant?: 'accent' | 'info' | 'warning' | 'danger'
}

export interface DocSection {
  id: string
  heading: string
  badge?: string
  signature?: CodeBlock
  fullTypes?: CodeBlock
  paragraphs: string[]
  bullets?: string[]
  table?: DocTable
  code?: CodeBlock
  codes?: CodeBlock[]
  tip?: DocTip
}

export interface HookMetaBadges {
  category: string
  pkg: string
  cleanup: string
  ssr: string
}

export type HookDemoKind =
  | 'local-storage'
  | 'session-storage'
  | 'debounce'
  | 'throttle'
  | 'async-action'
  | 'store'
  | 'element-effect'
  | 'event-listener'
  | 'resize-observer'
  | 'intersection-observer'
  | 'click-outside'
  | 'media-query'

export interface HooksPageEntry {
  slug: string
  kind: 'guide' | 'hook'
  category: HooksCategoryId
  title: string
  navLabel: string
  summary: string
  shortDesc: string
  meta?: HookMetaBadges
  demo?: HookDemoKind
  sections: DocSection[]
  seeAlso?: Array<{ label: string; href: string; external?: boolean }>
}

export interface SearchIndexItem {
  id: string
  title: string
  subtitle: string
  group: string
  keywords: string
  external?: boolean
}
