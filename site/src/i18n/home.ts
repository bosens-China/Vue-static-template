import type { SiteLocale } from './ui.js'

export interface PortalSubSiteCopy {
  title: string
  pkg: string
  description: string
  primaryLabel: string
  secondaryLinks: readonly string[]
  goAria: string
}

export interface PortalPackageItem {
  pkg: string
  description: string
}

export interface HomeContent {
  metaTitle: string
  metaDescription: string
  ogDescription: string
  heroLead: string
  heroHighlight: string
  heroTail: string
  subtitle: string
  heroCta: string
  cliCommand: string
  cliCopyAria: string
  cliCopiedLabel: string
  directoryAria: string
  compareAria: string
  ecosystemAria: string
  framework: {
    title: string
    pkg: string
    description: string
    guideLabel: string
    apiLabel: string
    playgroundLabel: string
    goAria: string
    sourceTitle: string
    sourceKind: string
    outputTitle: string
    outputBadge: string
    htmlNote: string
    commonCssNote: string
    pageCssNote: string
    jsZeroNote: string
    jsComment: string
  }
  lulu: PortalSubSiteCopy
  hooks: PortalSubSiteCopy
  packages: readonly PortalPackageItem[]
}

const HOME_CONTENT: Record<SiteLocale, HomeContent> = {
  zh: {
    metaTitle: 'Vue Static Template · 编译期 Vue 3 静态出包文档中心',
    metaDescription:
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页编译为 0 B JS 的可读 HTML 和压缩 CSS，交互区域按需编译为细粒度原生 JS，配套 LuLu UI 与 Hooks 生态。',
    ogDescription:
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页 0 B JS，交互区域按需编译为可读原生 JS。',
    heroLead: '渐进式',
    heroHighlight: '零水合',
    heroTail: 'Vue 静态站',
    subtitle: '沿用 Vue 3 单文件组件语法，在编译期直出语义化 HTML、分层 CSS 与按需脚本。',
    heroCta: '进入文档',
    cliCommand: 'pnpm create vue-static',
    cliCopyAria: '复制创建命令 pnpm create vue-static',
    cliCopiedLabel: '已复制',
    directoryAria: '文档站点索引',
    compareAria: '编译产物对比',
    ecosystemAria: '生态子包',
    framework: {
      title: 'Vue Static 核心框架',
      pkg: 'vite-plugin-vue-static',
      description:
        '基于 Vite 8 与 Oxc 的零水合编译器，内置类型安全路由、多语言出包与实时编译面板。',
      guideLabel: '指南',
      apiLabel: 'API 字典',
      playgroundLabel: '在线游乐场',
      goAria: '前往核心框架文档',
      sourceTitle: 'Counter.vue',
      sourceKind: 'Vue 3 SFC',
      outputTitle: 'dist/',
      outputBadge: '0 B JS',
      htmlNote: '可读静态 HTML',
      commonCssNote: '跨页公共底座',
      pageCssNote: '页面独立样式',
      jsZeroNote: '纯静态页 0 B JS',
      jsComment: '// 交互页按需输出局部脚本，无 VDOM 与水合运行时',
    },
    lulu: {
      title: 'LuLu UI 组件库',
      pkg: '@vue-static-template/lulu',
      description: '专为零水合站点打磨的源码级组件库，涵盖表单、导航、反馈与双色主题系统。',
      primaryLabel: '浏览组件库',
      secondaryLinks: ['快速上手', '主题定制'],
      goAria: '前往 LuLu UI 文档',
    },
    hooks: {
      title: 'Hooks 组合式函数',
      pkg: '@vue-static-template/use',
      description: '面向原生静态页面的轻量交互原语，按需引入跨组件状态、持久化与 DOM 观察器。',
      primaryLabel: '查看 Hooks 文档',
      secondaryLinks: ['defineStore', 'DOM 观察器'],
      goAria: '前往 Hooks 文档',
    },
    packages: [
      {
        pkg: '@vue-static-template/node',
        description: '离线编程式编译，适合邮件 HTML 与报表导出。',
      },
      {
        pkg: '@vue-static-template/core',
        description: '纯编译内核，兼容 Node 与浏览器双端运行。',
      },
      {
        pkg: '@vue-static-template/markdown',
        description: '按需接入的 Markdown 页面扩展与代码高亮。',
      },
      {
        pkg: 'create-vue-static',
        description: '零依赖脚手架，一行命令创建规范静态工程。',
      },
    ],
  },
  en: {
    metaTitle: 'Vue Static Template · Documentation Hub',
    metaDescription:
      'Compile static Vue 3 SFCs into readable 0 B JS HTML and minified CSS on Vite 8, with optional zero-VDOM LuLu UI components and signal-based Hooks.',
    ogDescription:
      'Vite 8 Vue 3 static site compiler. 0 B JS for static pages and fine-grained native JS for interactive islands.',
    heroLead: 'Progressive ',
    heroHighlight: 'Zero-Hydration',
    heroTail: 'Static Vue Sites',
    subtitle:
      'Author with Vue 3 SFC syntax and compile directly into semantic HTML, layered CSS, and on-demand scripts.',
    heroCta: 'Get Started',
    cliCommand: 'pnpm create vue-static',
    cliCopyAria: 'Copy command pnpm create vue-static',
    cliCopiedLabel: 'Copied',
    directoryAria: 'Documentation directory',
    compareAria: 'Build output comparison',
    ecosystemAria: 'Ecosystem packages',
    framework: {
      title: 'Vue Static Framework',
      pkg: 'vite-plugin-vue-static',
      description:
        'Zero-hydration compiler powered by Vite 8 and Oxc, with type-safe routing, i18n builds, and a live inspector.',
      guideLabel: 'Guide',
      apiLabel: 'API Reference',
      playgroundLabel: 'Playground',
      goAria: 'Open Core Framework documentation',
      sourceTitle: 'Counter.vue',
      sourceKind: 'Vue 3 SFC',
      outputTitle: 'dist/',
      outputBadge: '0 B JS',
      htmlNote: 'Readable static HTML',
      commonCssNote: 'Shared layout CSS base',
      pageCssNote: 'Per-page stylesheet',
      jsZeroNote: '0 B JS on static pages',
      jsComment: '// Interactive islands emit scoped scripts — zero VDOM or hydration',
    },
    lulu: {
      title: 'LuLu UI',
      pkg: '@vue-static-template/lulu',
      description:
        'Source-level Vue SFC component library for zero-hydration sites, covering forms, navigation, overlays, and dual themes.',
      primaryLabel: 'Explore LuLu UI',
      secondaryLinks: ['Quick Start', 'Theming'],
      goAria: 'Open LuLu UI documentation',
    },
    hooks: {
      title: 'Hooks & State',
      pkg: '@vue-static-template/use',
      description:
        'Lightweight browser composables for static pages, including cross-page defineStore persistence and DOM observers.',
      primaryLabel: 'Explore Hooks',
      secondaryLinks: ['defineStore', 'DOM Observers'],
      goAria: 'Open Hooks documentation',
    },
    packages: [
      {
        pkg: '@vue-static-template/node',
        description: 'Vite-free Node.js compiler for email HTML and offline reports.',
      },
      {
        pkg: '@vue-static-template/core',
        description: 'Pure compiler kernel running in both Node.js and browsers.',
      },
      {
        pkg: '@vue-static-template/markdown',
        description: 'Opt-in Frontmatter Markdown extension with syntax highlighting.',
      },
      {
        pkg: 'create-vue-static',
        description: 'Zero-dependency CLI scaffold for standard static Vue projects.',
      },
    ],
  },
}

export function getHomeContent(locale: SiteLocale): HomeContent {
  return HOME_CONTENT[locale] ?? HOME_CONTENT.zh
}
