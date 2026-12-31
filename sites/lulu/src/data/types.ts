export type ComponentCategory =
  | '基础'
  | '布局'
  | '导航'
  | '表单'
  | '内容与文档'
  | '数据与营销'
  | '浮层'
  | '反馈'

export const CATEGORY_ORDER: readonly ComponentCategory[] = [
  '基础',
  '布局',
  '导航',
  '表单',
  '内容与文档',
  '数据与营销',
  '浮层',
  '反馈',
]

export const CORE_CATEGORIES: ReadonlySet<ComponentCategory> = new Set([
  '基础',
  '布局',
  '导航',
  '表单',
])

export const RICH_CATEGORIES: ReadonlySet<ComponentCategory> = new Set([
  '内容与文档',
  '数据与营销',
  '浮层',
  '反馈',
])

export interface TocItem {
  readonly id: string
  readonly title: string
  readonly level: 2 | 3
}

export interface ComponentAlias {
  readonly name: string
  readonly parentSlug: string
  readonly anchor?: string
  readonly titleZh: string
  readonly titleEn: string
  readonly summaryZh: string
  readonly summaryEn: string
}

export interface ComponentMeta {
  readonly dir: string
  readonly name: string
  readonly slug: string
  readonly title: string
  readonly category: ComponentCategory
  readonly order: number
  readonly tier: string
  readonly isZeroJs: boolean
  readonly importPath: string
  readonly usageCode: string
  readonly summary: string
  readonly aliases: readonly string[]
}

export interface ComponentCategoryGroup {
  readonly category: ComponentCategory
  readonly items: readonly ComponentMeta[]
}

export interface MarkdownSectionBlock {
  readonly kind: 'markdown'
  readonly html: string
}

export interface DemoSectionBlock {
  readonly kind: 'demo'
  readonly demoId: string
  readonly anchorId: string
  readonly title: string
  readonly description: string
  readonly file: string
  readonly code: string
  readonly highlightedHtml: string
}

export type DocSectionBlock = MarkdownSectionBlock | DemoSectionBlock

export interface RawDemoDirective {
  readonly kind: 'demo'
  readonly demoId: string
  readonly title: string
  readonly description: string
  readonly file: string
}

export interface RawMarkdownChunk {
  readonly kind: 'markdown'
  readonly markdown: string
}

export type RawDocChunk = RawMarkdownChunk | RawDemoDirective

export interface CompiledComponentDoc {
  readonly meta: ComponentMeta
  readonly sections: readonly DocSectionBlock[]
  readonly toc: readonly TocItem[]
}

export interface LuluGuideMeta {
  readonly file: string
  readonly slug: string
  readonly title: string
  readonly group: string
  readonly order: number
  readonly summary: string
}

export interface CompiledLuluGuideDoc {
  readonly meta: LuluGuideMeta
  readonly html: string
  readonly toc: readonly TocItem[]
}

export interface PagerLinkItem {
  readonly slug: string
  readonly title: string
}

export interface SearchRecord {
  readonly title: string
  readonly subtitle: string
  readonly group: string
  readonly path: string
  readonly keywords: string
}
