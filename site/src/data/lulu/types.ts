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

export interface TocItem {
  readonly id: string
  readonly title: string
  readonly level: 2 | 3
}

export interface ComponentMeta {
  readonly dir: string
  readonly name: string
  readonly slug: string
  readonly title: string
  readonly category: ComponentCategory
  readonly order: number
  readonly tier: string
  readonly importPath: string
  readonly usageCode: string
  readonly summary: string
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

export interface DemoRegistryEntry {
  readonly slug: string
  readonly dir: string
  readonly category: ComponentCategory
  readonly demoId: string
  readonly title: string
  readonly description: string
  readonly file: string
  readonly sourcePath: string
  readonly importSpecifier: string
}

export interface LuluNavItem {
  readonly slug: string
  readonly label: string
  readonly subtitle?: string
  readonly kind: 'guide' | 'component'
}

export interface LuluNavGroup {
  readonly title: string
  readonly items: readonly LuluNavItem[]
}
