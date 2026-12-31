export interface EnApiPageMetaEntry {
  title: string
  summary: string
  group: string
}

export const enApiUi = {
  indexTitle: 'API Index',
  indexMetaTitle: 'API Reference · Vue Static Template',
  indexMetaDescription:
    'Complete public API dictionary for Vue Static Template: filter SFC macros, reactivity primitives, Vite 8 plugin options, CLI commands, and official packages.',
  indexDescription:
    'Symbol dictionary organized by feature domain. Filter live by name or keyword, then jump directly to type signatures and examples.',
  searchPlaceholder: 'Filter API (for example ref, usePage, vueStatic)...',
  searchAriaLabel: 'Filter API index',
  filterAriaLabel: 'Filter APIs by module',
  allTab: 'All',
  emptyTitle: 'No matching API',
  emptyDescription: 'Try another keyword or press ⌘K to search guides and symbols.',
  sidebarTitle: 'API Reference',
  sidebarOverviewGroup: 'Overview',
  sidebarIndexLabel: 'API Index',
  sidebarEcosystemGroup: 'Ecosystem',
  sidebarHooksLink: 'Hooks (@vue-static-template/use)',
  hooksCardBadge: 'Standalone Docs',
  hooksCardTitle: 'Composables & Stores (@vue-static-template/use)',
  hooksCardDesc:
    'Looking for defineStore(), useLocalStorage(), debounce/throttle, or DOM observers? Browse the dedicated Hooks documentation site.',
  hooksCardCta: 'Open Hooks Docs',
  sectionType: 'Type',
  sectionDetails: 'Details',
  sectionParams: 'Parameters & Options',
  sectionExamples: 'Examples',
  sectionSeeAlso: 'See Also',
  viewRelatedTypes: 'View related types',
  jumpToPrefix: 'Jump to ',
  pagerPrev: 'Previous',
  pagerNext: 'Next',
  zhBodyNoticeTitle: 'Parameter descriptions are currently in Chinese',
  zhBodyNoticeBody:
    'TypeScript signatures and code examples match the exact public API. Detailed parameter prose falls back to Chinese until translated.',
  zhBodyLinkLabel: 'View Chinese API page',
} as const

export const enApiGroupLabels: Record<string, string> = {
  '单文件组件（SFC）': 'Single-File Components',
  '响应式 API': 'Reactivity API',
  'Vite 插件与工具链': 'Vite Plugin & Tooling',
  官方扩展与底层包: 'Official Packages',
}

export const enApiBadgeLabels: Record<string, string> = {
  'Vue 全局宏': 'Vue Global Macro',
  编译期: 'Compile-Time',
  编译期剪枝: 'Compile-Time Pruning',
  编译期宏: 'Compile-Time Macro',
  '按需激活 / Islands': 'Islands Hydration',
  '0 B / 信号内核': '0 B / Proxy Kernel',
  信号内核: 'Proxy Kernel',
  工具函数: 'Utility',
  共享导出: 'Shared Exports',
  'Vite 8 插件': 'Vite 8 Plugin',
  批量路由: 'Batch Routes',
  静态端点: 'Static Endpoints',
  诊断配置: 'Diagnostics',
  '工具 API': 'Tools API',
  CLI: 'CLI',
  扩展接口: 'Extension API',
  'Markdown 扩展': 'Markdown Extension',
  'Node.js 内核': 'Node.js Kernel',
  'Browser 子入口': 'Browser Entry',
}

export const enApiItemTitles: Record<string, string> = {
  'layout-injected-props': 'layout.vue Injected Props',
  'imports-and-client-types': 'Import Sources & client.d.ts',
  'batch-paths': '.paths.{ts,js,json} Convention',
  'ts-endpoints': '.ts Static File Endpoints',
  'files-option': 'files Virtual Static Files',
  'markdown-components': 'components & containers',
  'diagnostics-and-utilities': 'Diagnostics, Resolver & Core Utilities',
}

export const enApiPageMeta: Record<string, EnApiPageMetaEntry> = {
  'sfc-macros': {
    group: 'Single-File Components',
    title: 'Component Macros & Slots',
    summary:
      'Vue 3 global compile-time macros usable inside <script setup lang="ts"> with zero runtime import.',
  },
  'page-macros': {
    group: 'Single-File Components',
    title: 'Page & Routing Macros',
    summary:
      'Compile-time page metadata, page context, type-safe internal links, and auto-injected layout props.',
  },
  'dom-and-async': {
    group: 'Single-File Components',
    title: 'DOM & Lazy Activation',
    summary:
      'Imperative DOM refs, stable compile-time unique IDs, and Islands Hydration triggers for below-the-fold widgets.',
  },
  'reactivity-core': {
    group: 'Reactivity API',
    title: 'Reactivity: Core',
    summary:
      'Primitives for interactive state, derived values, and watchers. Non-escaping local scalars erase to 0 B; deeper state shares one lazy Proxy kernel.',
  },
  'reactivity-utilities': {
    group: 'Reactivity API',
    title: 'Reactivity: Utilities & Advanced',
    summary:
      'Shallow refs, unwrapping helpers, synchronous effect(), and package import rules for composables and zero-VDOM UI libraries.',
  },
  'vite-plugin': {
    group: 'Vite Plugin & Tooling',
    title: 'vueStatic() Plugin Options',
    summary:
      'Official Vite 8 plugin (vite >= 8.4.0) powering src/pages/ routing, nested layout.vue, build.assetsDir, asset rewriting, hashing, and chunk splitting.',
  },
  'routing-and-endpoints': {
    group: 'Vite Plugin & Tooling',
    title: 'Batch Routes & Static Endpoints',
    summary:
      'Expand dynamic routes via definePaths() and .paths.* files, and emit arbitrary static files from .ts endpoints or the files option.',
  },
  'diagnostics-and-cli': {
    group: 'Vite Plugin & Tooling',
    title: 'Diagnostics, CLI & Extensions',
    summary:
      'Configure diagnostic severities and gates, run vue-static check / inspect or programmatic tools, and author content extensions.',
  },
  markdown: {
    group: 'Official Packages',
    title: '@vue-static-template/markdown',
    summary:
      'Optional Markdown content extension adding .md pages, frontmatter validation, component mapping, and build-time getPages() queries.',
  },
  node: {
    group: 'Official Packages',
    title: '@vue-static-template/node',
    summary:
      'Zero-Vite programmatic Node.js compiler returning in-memory outputs with asset resolution, caching, HTML shell injection, and inline CSS.',
  },
  core: {
    group: 'Official Packages',
    title: '@vue-static-template/core',
    summary:
      'Pure compiler kernel with zero filesystem I/O or HTML shell coupling, exposing Node, ./browser, and ./reactivity entry points.',
  },
}
