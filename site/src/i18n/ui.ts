export type SiteLocale = 'zh' | 'en'
export type SiteBrandId = 'portal' | 'framework' | 'lulu' | 'hooks'

export interface SiteHubMessages {
  hubLabel: string
  backToHub: string
  drawerGroupTitle: string
  portalName: string
  frameworkName: string
  frameworkShort: string
  luluName: string
  hooksName: string
}

export interface SiteNavMessages {
  docs: string
  api: string
  components: string
  hooks: string
  playground: string
  luluOverview: string
  luluGuides: string
  luluTheming: string
  hooksOverview: string
  hooksStore: string
  hooksDom: string
  hooksAsync: string
  ariaDesktop: string
  ariaMobile: string
  drawerTitle: string
  openMenu: string
  githubAria: string
  switchLocaleLabel: string
  switchLocaleAria: string
}

export interface SiteSearchMessages {
  triggerLabel: string
  triggerAriaLabel: string
  dialogLabel: string
  inputAriaLabel: string
  placeholder: string
  emptyText: string
  loadingText: string
}

export interface SiteThemeMessages {
  auto: string
  light: string
  dark: string
  ariaLabel: string
  mobileAuto: string
  mobileLight: string
  mobileDark: string
}

export interface SiteSectionLayoutMessages {
  siderAriaLabel: string
  mobileAriaLabel: string
}

export interface SiteDocsLayoutMessages {
  title: string
  siderAriaLabel: string
  mobileAriaLabel: string
}

export interface SiteDocsPageMessages {
  jumpToPrefix: string
  viewDetails: string
  prevLabel: string
  nextLabel: string
  pagerAriaLabel: string
}

export interface SiteNotFoundMessages {
  metaTitle: string
  metaDescription: string
  headingAria: string
  title: string
  description: string
  backHome: string
  browseDocs: string
  browseLulu: string
  browseHooks: string
  openPlayground: string
}

export interface SiteUiMessages {
  hub: SiteHubMessages
  nav: SiteNavMessages
  search: SiteSearchMessages
  theme: SiteThemeMessages
  sectionLayout: SiteSectionLayoutMessages
  docsLayout: SiteDocsLayoutMessages
  docsPage: SiteDocsPageMessages
  notFound: SiteNotFoundMessages
  backTopLabel: string
  footerCopy: string
}

const SITE_UI: Record<SiteLocale, SiteUiMessages> = {
  zh: {
    hub: {
      hubLabel: '文档中心',
      backToHub: '返回文档中心',
      drawerGroupTitle: '文档站切换',
      portalName: 'Vue Static Template',
      frameworkName: 'Vue Static Template',
      frameworkShort: '核心框架',
      luluName: 'LuLu UI',
      hooksName: 'Hooks',
    },
    nav: {
      docs: '指南',
      api: 'API',
      components: '组件',
      hooks: 'Hooks',
      playground: '游乐场',
      luluOverview: '组件总览',
      luluGuides: '使用指南',
      luluTheming: '主题定制',
      hooksOverview: '概览',
      hooksStore: 'Store',
      hooksDom: 'DOM',
      hooksAsync: '状态与异步',
      ariaDesktop: '主导航',
      ariaMobile: '移动端导航',
      drawerTitle: '站点导航',
      openMenu: '打开导航菜单',
      githubAria: '访问 GitHub 仓库',
      switchLocaleLabel: 'EN',
      switchLocaleAria: 'Switch to English',
    },
    search: {
      triggerLabel: '搜索站内...',
      triggerAriaLabel: '打开全局搜索',
      dialogLabel: '站内搜索',
      inputAriaLabel: '搜索内容',
      placeholder: '搜索框架文档、LuLu 组件、Hooks、API...',
      emptyText: '未找到匹配内容，试试换个关键词',
      loadingText: '正在加载搜索索引...',
    },
    theme: {
      auto: '自动',
      light: '浅色',
      dark: '深色',
      ariaLabel: '主题模式切换',
      mobileAuto: '当前主题：跟随系统，点击切换为浅色模式',
      mobileLight: '当前主题：浅色模式，点击切换为深色模式',
      mobileDark: '当前主题：深色模式，点击切换为跟随系统',
    },
    sectionLayout: {
      siderAriaLabel: '侧边导航',
      mobileAriaLabel: '移动端目录',
    },
    docsLayout: {
      title: '文档目录',
      siderAriaLabel: '文档侧边导航',
      mobileAriaLabel: '移动端文档目录',
    },
    docsPage: {
      jumpToPrefix: '跳转到 ',
      viewDetails: '查看详情',
      prevLabel: '上一篇',
      nextLabel: '下一篇',
      pagerAriaLabel: '文档翻页导航',
    },
    notFound: {
      metaTitle: '404 · 页面未找到 · Vue Static Template',
      metaDescription: '你访问的页面不存在，可返回文档中心、框架指南、LuLu UI 或 Hooks 文档。',
      headingAria: '404 页面未找到',
      title: '页面未找到',
      description: '你访问的地址不存在或已迁移，可返回文档中心或前往各子站继续查阅。',
      backHome: '返回文档中心',
      browseDocs: '框架指南',
      browseLulu: 'LuLu UI',
      browseHooks: 'Hooks 文档',
      openPlayground: '在线游乐场',
    },
    backTopLabel: '返回顶部',
    footerCopy: 'MIT License · Vue Static Template',
  },
  en: {
    hub: {
      hubLabel: 'Hub',
      backToHub: 'Back to Documentation Hub',
      drawerGroupTitle: 'Documentation',
      portalName: 'Vue Static Template',
      frameworkName: 'Vue Static Template',
      frameworkShort: 'Framework',
      luluName: 'LuLu UI',
      hooksName: 'Hooks',
    },
    nav: {
      docs: 'Guide',
      api: 'API',
      components: 'Components',
      hooks: 'Hooks',
      playground: 'Playground',
      luluOverview: 'Components',
      luluGuides: 'Guides',
      luluTheming: 'Theming',
      hooksOverview: 'Overview',
      hooksStore: 'Store',
      hooksDom: 'DOM',
      hooksAsync: 'State & Async',
      ariaDesktop: 'Main navigation',
      ariaMobile: 'Mobile navigation',
      drawerTitle: 'Navigation',
      openMenu: 'Open navigation menu',
      githubAria: 'Visit GitHub repository',
      switchLocaleLabel: '中文',
      switchLocaleAria: '切换为中文',
    },
    search: {
      triggerLabel: 'Search docs...',
      triggerAriaLabel: 'Open global search',
      dialogLabel: 'Site search',
      inputAriaLabel: 'Search documentation',
      placeholder: 'Search guides, LuLu components, Hooks, API...',
      emptyText: 'No matching results found. Try another keyword.',
      loadingText: 'Loading search index...',
    },
    theme: {
      auto: 'Auto',
      light: 'Light',
      dark: 'Dark',
      ariaLabel: 'Color theme switcher',
      mobileAuto: 'Current theme: System, click to switch to Light',
      mobileLight: 'Current theme: Light, click to switch to Dark',
      mobileDark: 'Current theme: Dark, click to switch to System',
    },
    sectionLayout: {
      siderAriaLabel: 'Sidebar navigation',
      mobileAriaLabel: 'Mobile navigation',
    },
    docsLayout: {
      title: 'Guide',
      siderAriaLabel: 'Guide sidebar navigation',
      mobileAriaLabel: 'Mobile guide navigation',
    },
    docsPage: {
      jumpToPrefix: 'Jump to ',
      viewDetails: 'View details',
      prevLabel: 'Previous',
      nextLabel: 'Next',
      pagerAriaLabel: 'Guide pagination',
    },
    notFound: {
      metaTitle: '404 · Page Not Found · Vue Static Template',
      metaDescription:
        'The page you visited does not exist. Return to the hub or jump into the Framework Guide, LuLu UI, or Hooks.',
      headingAria: '404 Page Not Found',
      title: 'Page Not Found',
      description:
        'The URL you requested does not exist or has moved. Return to the documentation hub or open a sub-site below.',
      backHome: 'Back to Hub',
      browseDocs: 'Framework Guide',
      browseLulu: 'LuLu UI',
      browseHooks: 'Hooks Docs',
      openPlayground: 'Playground',
    },
    backTopLabel: 'Back to top',
    footerCopy: 'MIT License · Vue Static Template',
  },
}

export function getSiteUi(locale: SiteLocale): SiteUiMessages {
  return SITE_UI[locale] ?? SITE_UI.zh
}
