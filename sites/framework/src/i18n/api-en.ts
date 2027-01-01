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
  sidebarHooksLink: 'Hooks (use)',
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
  'Vue 全局宏 · 0 B': 'Vue Global Macro · 0 B',
  'Vue 全局宏 · 信号内核': 'Vue Global Macro · Proxy Kernel',
  '模板内置 · 0 B': 'Template Built-in · 0 B',
  '布局自动注入 · 0 B': 'Layout-Injected · 0 B',
  编译期专用宏: 'Compile-Time Macro',
  '编译期专用宏 · 0 B': 'Compile-Time Macro · 0 B',
  '编译期专用宏 · 延迟激活': 'Compile-Time Macro · Lazy Hydration',
  激活策略: 'Hydration Strategy',
  '0 B 擦除 / 信号内核': '0 B Erased / Proxy Kernel',
  信号内核: 'Proxy Kernel',
  组合式工具: 'Composable Helper',
  底层原语: 'Low-Level Primitive',
  TypeScript: 'TypeScript',
  'Vite 8 插件': 'Vite 8 Plugin',
  类型安全路由: 'Typed Routing',
  动态路由契约: 'Dynamic Routes Contract',
  'Node.js 构建与开发': 'Node.js Build & Dev',
  插件选项: 'Plugin Option',
  质量门禁: 'Quality Gate',
  '工具 API': 'Tools API',
  CLI: 'CLI',
  扩展契约: 'Extension Contract',
  ContentExtension: 'ContentExtension',
  编译期组件映射: 'Compile-Time Component Map',
  校验钩子: 'Validation Hook',
  构建期内容查询: 'Build-Time Content Query',
  '零 Vite · 纯内存': 'Zero-Vite · In-Memory',
  内联编译: 'Inline Compile',
  缓存复用: 'Cache Reuse',
  模块解析: 'Module Resolution',
  'HTML 壳组装': 'HTML Shell',
  'Node.js 内核': 'Node.js Kernel',
  单组件编译: 'Single-SFC Compile',
  多错误聚合校验: 'Multi-Error Check',
  'Browser 子入口': 'Browser Entry',
  运行时适配器: 'Runtime Adapter',
  共享导出: 'Shared Exports',
}

export const enApiImportHints: Record<string, string> = {
  'sfc-macros': 'Global built-ins in <script setup lang="ts"> (no import needed)',
}

export const enApiSignatureTitles: Record<string, string> = {
  类型签名: 'Type signature',
  导出签名: 'Exports signature',
  核心类型与工具签名: 'Core types & utility signatures',
  '类型签名（@vue-static-template/markdown/content）':
    'Type signature (@vue-static-template/markdown/content)',
  类型签名与优先级: 'Type signature & precedence',
  命令用法: 'CLI usage',
  '类型签名（vite-plugin-vue-static/tools）': 'Type signature (vite-plugin-vue-static/tools)',
  端点导出类型: 'Endpoint export types',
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

export const enApiSeeAlsoLabels: Record<string, string> = {
  '$slots 编译期剪枝': '$slots compile-time pruning',
  'Recipes · Frontmatter 校验': 'Recipes · Frontmatter Validation',
  'Recipes · 博客目录、上一篇/下一篇与分页': 'Recipes · Blog TOC, Prev/Next & Pagination',
  'Recipes · 博客目录与分页': 'Recipes · Blog TOC & Pagination',
  'checkSite() 编程式接口': 'checkSite() programmatic API',
  'createCompiler() 跨次缓存复用': 'createCompiler() shared cache',
  'href() 站内链接': 'href() internal links',
  'inspectSite() 编程式接口': 'inspectSite() programmatic API',
  'usePage() 完整页面上下文': 'usePage() page context',
  'usePage().headings 构建期目录': 'usePage().headings build-time TOC',
  'vueStatic({ files }) 虚拟静态文件': 'vueStatic({ files }) virtual files',
  '外部 · Hooks · @vue-static-template/use': 'External · Hooks · @vue-static-template/use',
  '外部 · Hooks · useAsyncAction': 'External · Hooks · useAsyncAction',
  '外部 · Hooks · useElementEffect': 'External · Hooks · useElementEffect',
  '外部 · Hooks · useElementEffect 第三方库挂载':
    'External · Hooks · useElementEffect 3rd-party mount',
  '批量路由 .paths.* 覆盖 meta': 'Batch .paths.* meta overrides',
  '批量路由与静态端点 API': 'Batch Routes & Static Endpoints API',
  '指南 · Node.js 编程式编译': 'Guide · Node.js Programmatic API',
  '指南 · Oxlint 外部宏检查': 'Guide · Oxlint & Macro Guard',
  '指南 · TypeScript 7.1 类型检查': 'Guide · TypeScript 7.1 Typechecking',
  '指南 · Vite 8 configLoader 与 files()': 'Guide · Vite 8 configLoader & files()',
  '指南 · Vite 8 构建、分层哈希与静态资源': 'Guide · Vite 8 Build, Hashing & Assets',
  '指南 · 事件处理和修饰符': 'Guide · Event Handling & Modifiers',
  '指南 · 代码格式化（接入 Oxfmt / Prettier）': 'Guide · Code Formatting (Oxfmt / Prettier)',
  '指南 · 动静拆分和多页性能': 'Guide · Performance & Static Islands',
  '指南 · 嵌套布局、路由和动态批量页': 'Guide · Nested Layouts, Routing & Batch Paths',
  '指南 · 嵌套布局与路由': 'Guide · Routing & Nested Layouts',
  '指南 · 常见问题与报错速查': 'Guide · Compile Limits & Error Reference',
  '指南 · 快速上手与 verify 命令': 'Guide · Quick Start & verify Command',
  '指南 · 插槽、编译期 $slots 剪枝和单根透传': 'Guide · Slots, $slots Pruning & Fallthrough',
  '指南 · 插槽与 useId': 'Guide · Slots & useId',
  '指南 · 插槽与单根透传': 'Guide · Slots & Single-Root Fallthrough',
  '指南 · 模板、插槽和静态语法': 'Guide · Templates, Slots & Static Syntax',
  '指南 · 父到子响应式 Props 同步': 'Guide · Parent-to-Child Reactive Prop Sync',
  '指南 · 编译内核和浏览器编译': 'Guide · Core & Browser Compiler',
  '指南 · 自定义组件 v-model': 'Guide · Custom Component v-model',
  '指南 · 表单 v-model 和模板引用': 'Guide · Form v-model & Template Refs',
  '指南 · 轻响应式': 'Guide · Reactivity & Composables',
  '指南 · 轻响应式与两档切换': 'Guide · Reactivity & Dual-Tier Compilation',
  '诊断策略与 CLI API': 'Diagnostics, CLI & Extensions API',
}
