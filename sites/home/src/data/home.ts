import type { HomeLocale } from './links.js'

export interface PortalSubLink {
  label: string
  key:
    | 'frameworkGuide'
    | 'frameworkApi'
    | 'frameworkPlayground'
    | 'luluStart'
    | 'luluTheming'
    | 'lulu'
    | 'hooksOverview'
    | 'hooksStore'
    | 'hooksDom'
}

export interface PortalProductCard {
  id: 'framework' | 'lulu' | 'hooks'
  title: string
  pkg: string
  metric: string
  description: string
  goAria: string
  hrefKey: 'framework' | 'lulu' | 'hooks'
  subLinks: readonly PortalSubLink[]
}

export interface PortalPackageItem {
  pkg: string
  scope: string
  name: string
  description: string
}

export interface HomeCopy {
  metaTitle: string
  metaDescription: string
  ogDescription: string
  eyebrow: string
  heroLead: string
  heroHighlight: string
  heroTail: string
  subtitle: string
  heroCta: string
  cliCommand: string
  cliCopyAria: string
  cliCopiedLabel: string
  compareAria: string
  sourceTitle: string
  sourceKind: string
  outputTitle: string
  outputBadge: string
  htmlNote: string
  commonCssNote: string
  pageCssNote: string
  jsZeroNote: string
  jsComment: string
  directoryAria: string
  directoryHeading: string
  ecosystemAria: string
  ecosystemHeading: string
  products: readonly PortalProductCard[]
  packages: readonly PortalPackageItem[]
}

export interface NotFoundCopy {
  metaTitle: string
  metaDescription: string
  headingAria: string
  title: string
  description: string
  backHome: string
  navAria: string
  browseFramework: string
  browseLulu: string
  browseHooks: string
}

const HOME_COPY: Record<HomeLocale, HomeCopy> = {
  zh: {
    metaTitle: 'Vue Static Template · 编译期 Vue 3 静态出包文档中心',
    metaDescription:
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页直出 0 B JS 语义化 HTML 与压缩 CSS，交互区域按需编译为细粒度原生 JS，配套 LuLu UI 与 Hooks 生态。',
    ogDescription:
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页 0 B JS，交互区域按需编译为细粒度原生 JS。',
    eyebrow: 'Vite 8 · 零水合 · TypeScript 7',
    heroLead: '渐进式',
    heroHighlight: '零水合',
    heroTail: 'Vue 静态站',
    subtitle: '沿用 Vue 3 单文件组件语法，在编译期直出语义化 HTML、分层 CSS 与按需脚本。',
    heroCta: '开始阅读',
    cliCommand: 'pnpm create vue-static',
    cliCopyAria: '复制创建命令 pnpm create vue-static',
    cliCopiedLabel: '已复制',
    compareAria: '编译源码与产物对比',
    sourceTitle: 'Counter.vue',
    sourceKind: 'Vue 3 SFC',
    outputTitle: 'dist/',
    outputBadge: '0 B 运行时',
    htmlNote: '语义化静态 HTML（默认压缩，可选可读）',
    commonCssNote: '跨页公共 CSS 底座',
    pageCssNote: '当前页独立样式',
    jsZeroNote: '纯静态页 0 B JS',
    jsComment: '// 标量交互直接擦除为原生 DOM，零 VDOM 与水合运行时',
    directoryAria: '产品与文档入口',
    directoryHeading: '文档与生态入口',
    ecosystemAria: '配套生态子包',
    ecosystemHeading: '生态子包',
    products: [
      {
        id: 'framework',
        title: '核心框架',
        pkg: 'vite-plugin-vue-static',
        metric: '0 B JS 静态',
        description:
          '基于 Vite 8 与 Oxc 的零水合静态编译器，内置类型安全路由、多语言出包与实时编译面板。',
        goAria: '前往核心框架文档',
        hrefKey: 'framework',
        subLinks: [
          { label: '指南', key: 'frameworkGuide' },
          { label: 'API 字典', key: 'frameworkApi' },
          { label: '游乐场', key: 'frameworkPlayground' },
        ],
      },
      {
        id: 'lulu',
        title: 'LuLu UI 组件库',
        pkg: '@vue-static-template/lulu',
        metric: '零 VDOM 组件',
        description:
          '专为零水合静态站打磨的源码级 SFC 组件库，涵盖表单、导航、浮层与双色主题系统。',
        goAria: '前往 LuLu UI 组件库文档',
        hrefKey: 'lulu',
        subLinks: [
          { label: '快速上手', key: 'luluStart' },
          { label: '主题定制', key: 'luluTheming' },
          { label: '全部组件', key: 'lulu' },
        ],
      },
      {
        id: 'hooks',
        title: 'Hooks 组合式函数',
        pkg: '@vue-static-template/use',
        metric: '12 个原语',
        description:
          '面向原生静态页面的轻量浏览器组合式函数，按需引入跨页持久化 Store 与 DOM 观察器。',
        goAria: '前往 Hooks 组合式函数文档',
        hrefKey: 'hooks',
        subLinks: [
          { label: '总览', key: 'hooksOverview' },
          { label: 'defineStore', key: 'hooksStore' },
          { label: 'DOM 与观察器', key: 'hooksDom' },
        ],
      },
    ],
    packages: [
      {
        pkg: '@vue-static-template/node',
        scope: '@vue-static-template/',
        name: 'node',
        description: '离线编程式编译，适合邮件 HTML 与报表导出。',
      },
      {
        pkg: '@vue-static-template/core',
        scope: '@vue-static-template/',
        name: 'core',
        description: '纯编译内核，兼容 Node 与浏览器双端运行。',
      },
      {
        pkg: '@vue-static-template/markdown',
        scope: '@vue-static-template/',
        name: 'markdown',
        description: '按需接入的 Markdown 页面扩展与代码高亮。',
      },
      {
        pkg: 'create-vue-static',
        scope: 'CLI',
        name: 'create-vue-static',
        description: '零依赖脚手架，一行命令创建规范静态工程。',
      },
    ],
  },
  en: {
    metaTitle: 'Vue Static Template · Zero-Hydration Vue 3 SSG',
    metaDescription:
      'Compile Vue 3 SFCs into minified 0 B JS semantic HTML and CSS on Vite 8 (with opt-in readable output), plus source-level LuLu UI components and lightweight browser Hooks.',
    ogDescription:
      'Vite 8 Vue 3 static site compiler. 0 B JS for static pages and fine-grained native JS for interactive islands.',
    eyebrow: 'Vite 8 · Zero Hydration · TypeScript 7',
    heroLead: 'Progressive ',
    heroHighlight: 'Zero-Hydration',
    heroTail: 'Static Vue Sites',
    subtitle:
      'Author with Vue 3 SFC syntax and compile directly into semantic HTML, layered CSS, and on-demand scripts.',
    heroCta: 'Get Started',
    cliCommand: 'pnpm create vue-static',
    cliCopyAria: 'Copy command pnpm create vue-static',
    cliCopiedLabel: 'Copied',
    compareAria: 'Source and build output comparison',
    sourceTitle: 'Counter.vue',
    sourceKind: 'Vue 3 SFC',
    outputTitle: 'dist/',
    outputBadge: '0 B Runtime',
    htmlNote: 'Semantic HTML (minified by default)',
    commonCssNote: 'Shared layout CSS base',
    pageCssNote: 'Per-page stylesheet',
    jsZeroNote: '0 B JS on static pages',
    jsComment: '// Scalar state erases to direct DOM ops — zero VDOM or hydration',
    directoryAria: 'Documentation portals',
    directoryHeading: 'Documentation & Ecosystem',
    ecosystemAria: 'Ecosystem packages',
    ecosystemHeading: 'Ecosystem Packages',
    products: [
      {
        id: 'framework',
        title: 'Framework',
        pkg: 'vite-plugin-vue-static',
        metric: '0 B JS Static',
        description:
          'Zero-hydration compiler powered by Vite 8 and Oxc, with type-safe routing, i18n builds, and a live inspector.',
        goAria: 'Open Framework documentation',
        hrefKey: 'framework',
        subLinks: [
          { label: 'Guide', key: 'frameworkGuide' },
          { label: 'API', key: 'frameworkApi' },
          { label: 'Playground', key: 'frameworkPlayground' },
        ],
      },
      {
        id: 'lulu',
        title: 'LuLu UI',
        pkg: '@vue-static-template/lulu',
        metric: 'Zero-VDOM SFCs',
        description:
          'Source-level Vue 3 SFC component library for static sites, covering forms, navigation, overlays, and dual themes.',
        goAria: 'Open LuLu UI documentation',
        hrefKey: 'lulu',
        subLinks: [
          { label: 'Getting Started', key: 'luluStart' },
          { label: 'Theming', key: 'luluTheming' },
          { label: 'Components', key: 'lulu' },
        ],
      },
      {
        id: 'hooks',
        title: 'Hooks & Composables',
        pkg: '@vue-static-template/use',
        metric: '12 Hooks',
        description:
          'Lightweight browser composables for static pages, including cross-page defineStore persistence and DOM observers.',
        goAria: 'Open Hooks documentation',
        hrefKey: 'hooks',
        subLinks: [
          { label: 'Overview', key: 'hooksOverview' },
          { label: 'defineStore', key: 'hooksStore' },
          { label: 'DOM & Observers', key: 'hooksDom' },
        ],
      },
    ],
    packages: [
      {
        pkg: '@vue-static-template/node',
        scope: '@vue-static-template/',
        name: 'node',
        description: 'Vite-free Node.js compiler for email HTML and offline reports.',
      },
      {
        pkg: '@vue-static-template/core',
        scope: '@vue-static-template/',
        name: 'core',
        description: 'Pure compiler kernel running in both Node.js and browsers.',
      },
      {
        pkg: '@vue-static-template/markdown',
        scope: '@vue-static-template/',
        name: 'markdown',
        description: 'Opt-in Frontmatter Markdown extension with syntax highlighting.',
      },
      {
        pkg: 'create-vue-static',
        scope: 'CLI',
        name: 'create-vue-static',
        description: 'Zero-dependency CLI scaffold for standard static Vue projects.',
      },
    ],
  },
}

const NOT_FOUND_COPY: Record<HomeLocale, NotFoundCopy> = {
  zh: {
    metaTitle: '404 · 页面未找到 · Vue Static Template',
    metaDescription: '请求的页面不存在，请返回首页或前往核心框架、LuLu UI 与 Hooks 文档。',
    headingAria: '404 页面未找到',
    title: '找不到你访问的页面',
    description: '链接可能已迁移至对应独立文档子站，请返回首页或直接进入下方文档入口。',
    backHome: '返回首页',
    navAria: '快捷文档入口',
    browseFramework: '核心框架文档',
    browseLulu: 'LuLu UI 组件库',
    browseHooks: 'Hooks 组合式函数',
  },
  en: {
    metaTitle: '404 · Page Not Found · Vue Static Template',
    metaDescription:
      'The requested page could not be found. Return home or jump to Framework, LuLu UI, or Hooks docs.',
    headingAria: '404 Page Not Found',
    title: 'This page could not be found',
    description:
      'The URL may have moved to one of our standalone documentation portals. Return home or pick a destination below.',
    backHome: 'Back to Home',
    navAria: 'Quick documentation links',
    browseFramework: 'Framework Docs',
    browseLulu: 'LuLu UI',
    browseHooks: 'Hooks & Composables',
  },
}

export function getHomeCopy(locale: HomeLocale): HomeCopy {
  return HOME_COPY[locale]
}

export function getNotFoundCopy(locale: HomeLocale): NotFoundCopy {
  return NOT_FOUND_COPY[locale]
}
