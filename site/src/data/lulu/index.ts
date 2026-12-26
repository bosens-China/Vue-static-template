import {
  groupComponentsByCategory,
  loadAllComponentMetas,
  LULU_COMPONENTS_ROOT,
} from './components.js'
import { loadAllLuluGuideMetas, LULU_GUIDES_ROOT } from './guides.js'
import type { LuluNavGroup } from './types.js'

export { highlightApiTables } from './api-table-highlight.js'
export {
  compileAllComponentDocs,
  compileComponentDoc,
  compileComponentDocBySlug,
  getComponentMetaBySlug,
  groupComponentsByCategory,
  loadAllComponentMetas,
  LULU_COMPONENTS_ROOT,
  parseComponentFrontmatter,
} from './components.js'
export {
  DEMO_CODE_PROP_SLUGS,
  getDemosByCategory,
  getDemosForComponent,
  loadAllDemoEntries,
  readDemoSource,
} from './demo-registry.js'
export {
  compileAllLuluGuideDocs,
  compileLuluGuideDoc,
  loadAllLuluGuideMetas,
  LULU_GUIDES_ROOT,
  parseGuideFrontmatter,
} from './guides.js'
export {
  createSlugger,
  highlightVueCode,
  parseMarkdownWithDemoDirectives,
  renderMarkdownHtml,
  type MarkdownRenderOptions,
} from './markdown.js'
export {
  CATEGORY_ORDER,
  type CompiledComponentDoc,
  type CompiledLuluGuideDoc,
  type ComponentCategory,
  type ComponentCategoryGroup,
  type ComponentMeta,
  type DemoRegistryEntry,
  type DemoSectionBlock,
  type DocSectionBlock,
  type LuluGuideMeta,
  type LuluNavGroup,
  type LuluNavItem,
  type MarkdownSectionBlock,
  type RawDemoDirective,
  type RawDocChunk,
  type RawMarkdownChunk,
  type TocItem,
} from './types.js'

export function buildLuluNavGroups(
  guidesRoot = LULU_GUIDES_ROOT,
  componentsRoot = LULU_COMPONENTS_ROOT,
): LuluNavGroup[] {
  const guides = loadAllLuluGuideMetas(guidesRoot)
  const componentGroups = groupComponentsByCategory(loadAllComponentMetas(componentsRoot))
  const groups: LuluNavGroup[] = []

  if (guides.length > 0) {
    groups.push({
      title: '使用指南',
      items: guides.map((guide) => ({
        slug: guide.slug,
        label: guide.title,
        kind: 'guide',
      })),
    })
  }

  for (const group of componentGroups) {
    groups.push({
      title: group.category,
      items: group.items.map((item) => ({
        slug: item.slug,
        label: item.name,
        subtitle: item.title,
        kind: 'component',
      })),
    })
  }

  return groups
}
