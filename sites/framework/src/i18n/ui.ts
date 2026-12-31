export type FrameworkLocale = 'zh' | 'en'

export interface FrameworkUiMessages {
  brandTitle: string
  brandShort: string
  nav: {
    home: string
    guide: string
    api: string
    playground: string
    ecosystem: string
    currentSite: string
    ecosystemSites: {
      portal: { label: string; desc: string }
      framework: { label: string; desc: string }
      lulu: { label: string; desc: string }
      hooks: { label: string; desc: string }
    }
    ariaDesktop: string
    ariaMobile: string
    openMenu: string
    closeMenu: string
    mobileMenu: string
    drawerExternalGroup: string
    githubAria: string
    switchLocaleLabel: string
    switchLocaleAria: string
    themeAria: string
  }
  search: {
    triggerLabel: string
    triggerAria: string
    placeholder: string
    loading: string
    empty: string
    navHint: string
    openHint: string
    closeHint: string
    clearAria: string
    closeAria: string
  }
  docs: {
    siderAria: string
    mobileTitle: string
    jumpToPrefix: string
    prevLabel: string
    nextLabel: string
    pagerAria: string
    tocTitle: string
    viewMarkdown: string
    backToTop: string
    copy: string
    copied: string
    zhNoticeTitle: string
    zhNoticeBody: string
    zhNoticeLink: string
  }
  footer: {
    copy: string
    frameworkLlms: string
    rootLlms: string
    github: string
  }
  overview: {
    metaTitle: string
    metaDescription: string
    eyebrow: string
    title: string
    subtitle: string
    primaryCta: string
    secondaryApi: string
    secondaryPlayground: string
    installCmd: string
    copyInstallAria: string
    copiedInstallLabel: string
    entriesHeading: string
    entries: Array<{
      id: 'guide' | 'api' | 'playground'
      badge: string
      title: string
      description: string
      cta: string
    }>
    tiersHeading: string
    tiersSubtitle: string
    tiers: Array<{
      badge: string
      size: string
      title: string
      description: string
      triggers: string
    }>
  }
}

const FRAMEWORK_UI: Record<FrameworkLocale, FrameworkUiMessages> = {
  zh: {
    brandTitle: 'Vue Static · Framework',
    brandShort: 'Framework',
    nav: {
      home: '首页',
      guide: '指南',
      api: 'API 参考',
      playground: '游乐场',
      ecosystem: '友情链接',
      currentSite: '当前站点',
      ecosystemSites: {
        portal: { label: '总门户', desc: '全生态总览与项目导航' },
        framework: { label: '核心框架', desc: '指南、API 字典与在线游乐场' },
        lulu: { label: 'LuLu UI', desc: '零 VDOM 现代组件库文档' },
        hooks: { label: 'Hooks', desc: '组合式函数与共享 Store' },
      },
      ariaDesktop: '框架文档主导航',
      ariaMobile: '框架文档移动导航',
      openMenu: '打开导航菜单',
      closeMenu: '关闭菜单',
      mobileMenu: '目录',
      drawerExternalGroup: '友情链接',
      githubAria: '访问 GitHub 仓库',
      switchLocaleLabel: 'EN',
      switchLocaleAria: 'Switch to English',
      themeAria: '切换浅色或深色主题',
    },
    search: {
      triggerLabel: '搜索文档',
      triggerAria: '打开框架文档搜索',
      placeholder: '搜索指南、API 符号、错误码…',
      loading: '正在加载搜索索引…',
      empty: '未找到匹配内容，换个关键词试试',
      navHint: '切换',
      openHint: '打开',
      closeHint: '关闭',
      clearAria: '清空搜索词',
      closeAria: '关闭搜索',
    },
    docs: {
      siderAria: '文档侧边导航',
      mobileTitle: '指南目录',
      jumpToPrefix: '跳转到 ',
      prevLabel: '上一篇',
      nextLabel: '下一篇',
      pagerAria: '文档翻页导航',
      tocTitle: '本页目录',
      viewMarkdown: '查看 Markdown',
      backToTop: '回到顶部',
      copy: '复制',
      copied: '已复制',
      zhNoticeTitle: '本篇正文当前为中文版本',
      zhNoticeBody: '完整英文翻译正在逐步补齐中，可先阅读中文原版。',
      zhNoticeLink: '查看中文原版',
    },
    footer: {
      copy: 'MIT License · Vue Static Template',
      frameworkLlms: 'framework/llms.txt',
      rootLlms: '总站 llms.txt',
      github: 'GitHub',
    },
    overview: {
      metaTitle: 'Framework 文档 · Vue Static Template',
      metaDescription:
        'Vue Static Template 核心框架文档、完整 API 字典参考与浏览器在线游乐场：编译期 Vue 3 静态出包、0 B 静态页与按需交互孤岛。',
      eyebrow: 'Vite 8 · 零水合 · TypeScript 7.1 Content Mapper',
      title: '编译期 Vue 3 静态出包',
      subtitle:
        '用熟悉的 Vue 3 单文件组件编写页面，构建期直接输出语义化 HTML、现代 CSS 与按需细粒度原生 ESM，告别虚拟 DOM 与客户端水合负担。',
      primaryCta: '从指南开始',
      secondaryApi: '浏览 API 字典',
      secondaryPlayground: '打开在线游乐场',
      installCmd: 'pnpm create vue-static my-site',
      copyInstallAria: '复制创建命令',
      copiedInstallLabel: '已复制',
      entriesHeading: '快速入口',
      entries: [
        {
          id: 'guide',
          badge: 'Guide',
          title: '系统指南与 Recipes',
          description:
            '从零搭建首个 0 B JS 站点，掌握 SFC 语法边界、多页嵌套布局、双语路由、Vite 8 构建策略与高频实战方案。',
          cta: '阅读指南',
        },
        {
          id: 'api',
          badge: 'Reference',
          title: 'API 符号字典',
          description:
            '按 SFC 宏、响应式原语、Vite 8 插件选项、CLI 诊断与底层包组织的完整类型签名、参数表与可运行示例。',
          cta: '查阅 API',
        },
        {
          id: 'playground',
          badge: 'Browser Core',
          title: '在线游乐场',
          description:
            '基于 @vue-static-template/core/browser 在浏览器内实时编译 Vue 3 SFC，同步预览效果与完整 dist/ 产物目录树。',
          cta: '立即体验',
        },
      ],
      tiersHeading: '三级按需编译模型',
      tiersSubtitle: '按组件实际用到的能力自动分层输出，你不需要手动标注任何岛屿边界或水合模式。',
      tiers: [
        {
          badge: 'Tier 1',
          size: '0 B JS',
          title: '纯静态直出',
          description:
            '仅使用 defineProps、常量数据、静态 v-if/v-for 与插槽的组件在构建期完全展开为原生 HTML，零脚本注入。',
          triggers: '默认全部展示页、布局外壳与文章正文',
        },
        {
          badge: 'Tier 2',
          size: '0 B 共享运行时',
          title: '标量编译期擦除',
          description:
            '可证明安全的局部标量 ref() 与 computed() 直接编译为原生变量加最小 DOM 更新语句，不引入响应式内核。',
          triggers: '计数器、折叠抽屉、标签页切换、复制按钮',
        },
        {
          badge: 'Tier 3',
          size: '~3.7 KB gzip',
          title: '按需惰性 Proxy 内核',
          description:
            '涉及深层对象、数组、Map/Set、watch/watchEffect 或外部 useXxx 组合式函数时，全站共享单份零依赖响应式内核。',
          triggers: '复杂表单、动态列表、持久化 Store、观察器组合',
        },
      ],
    },
  },
  en: {
    brandTitle: 'Vue Static · Framework',
    brandShort: 'Framework',
    nav: {
      home: 'Home',
      guide: 'Guide',
      api: 'API',
      playground: 'Playground',
      ecosystem: 'Ecosystem',
      currentSite: 'Current',
      ecosystemSites: {
        portal: { label: 'Portal Home', desc: 'Suite overview & quick links' },
        framework: { label: 'Framework', desc: 'Guide, API reference & Playground' },
        lulu: { label: 'LuLu UI', desc: 'Zero-VDOM component library' },
        hooks: { label: 'Hooks', desc: 'Composables & shared stores' },
      },
      ariaDesktop: 'Framework main navigation',
      ariaMobile: 'Framework mobile navigation',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close menu',
      mobileMenu: 'Menu',
      drawerExternalGroup: 'Ecosystem',
      githubAria: 'Visit GitHub repository',
      switchLocaleLabel: '中文',
      switchLocaleAria: '切换为中文',
      themeAria: 'Toggle light or dark color theme',
    },
    search: {
      triggerLabel: 'Search',
      triggerAria: 'Open framework documentation search',
      placeholder: 'Search guides, API symbols, error codes…',
      loading: 'Loading search index…',
      empty: 'No matching results found. Try another keyword.',
      navHint: 'Navigate',
      openHint: 'Open',
      closeHint: 'Close',
      clearAria: 'Clear query',
      closeAria: 'Close search',
    },
    docs: {
      siderAria: 'Guide sidebar navigation',
      mobileTitle: 'Guide',
      jumpToPrefix: 'Jump to ',
      prevLabel: 'Previous',
      nextLabel: 'Next',
      pagerAria: 'Guide pagination',
      tocTitle: 'On this page',
      viewMarkdown: 'View Markdown',
      backToTop: 'Back to top',
      copy: 'Copy',
      copied: 'Copied',
      zhNoticeTitle: 'Article body is currently in Chinese',
      zhNoticeBody:
        'Code blocks and TypeScript signatures are exact. English prose for this page is coming soon.',
      zhNoticeLink: 'View Chinese version',
    },
    footer: {
      copy: 'MIT License · Vue Static Template',
      frameworkLlms: 'framework/llms.txt',
      rootLlms: 'Root llms.txt',
      github: 'GitHub',
    },
    overview: {
      metaTitle: 'Framework Docs · Vue Static Template',
      metaDescription:
        'Official Framework Guide, API Reference dictionary, and live browser Playground for Vue Static Template — compile-time Vue 3 SSG with 0 B JS static pages.',
      eyebrow: 'Vite 8 · Zero Hydration · TypeScript 7.1 Content Mapper',
      title: 'Compile-Time Vue 3 Static Sites',
      subtitle:
        'Author pages with familiar Vue 3 Single-File Components and compile directly to semantic HTML, modern CSS, and fine-grained native ESM — no Virtual DOM, no hydration markers.',
      primaryCta: 'Read the Guide',
      secondaryApi: 'API Reference',
      secondaryPlayground: 'Open Playground',
      installCmd: 'pnpm create vue-static my-site',
      copyInstallAria: 'Copy scaffold command',
      copiedInstallLabel: 'Copied',
      entriesHeading: 'Start Exploring',
      entries: [
        {
          id: 'guide',
          badge: 'Guide',
          title: 'Guide & Practical Recipes',
          description:
            'Scaffold a 0 B JS starter, learn SFC syntax boundaries, nested layouts, i18n routing, Vite 8 builds, and real-world recipes.',
          cta: 'Start reading',
        },
        {
          id: 'api',
          badge: 'Reference',
          title: 'API Reference Dictionary',
          description:
            'Filter every public SFC macro, reactivity primitive, Vite 8 plugin option, CLI tool, and package entry with full TS signatures.',
          cta: 'Browse APIs',
        },
        {
          id: 'playground',
          badge: 'Browser Core',
          title: 'Live Playground',
          description:
            'Compile Vue 3 SFCs directly in the browser via @vue-static-template/core/browser and inspect the live preview alongside dist/.',
          cta: 'Launch Playground',
        },
      ],
      tiersHeading: 'Three-Tier Compilation Model',
      tiersSubtitle:
        'Output scales automatically from what each component actually uses — no manual island annotations required.',
      tiers: [
        {
          badge: 'Tier 1',
          size: '0 B JS',
          title: 'Pure Static HTML',
          description:
            'Components using defineProps, constants, static v-if/v-for, and slots expand completely at build time with zero client scripts.',
          triggers: 'Landing pages, layouts, articles, cards',
        },
        {
          badge: 'Tier 2',
          size: '0 B Runtime Erasure',
          title: 'Scalar Erasure',
          description:
            'Provably safe local scalar ref() and computed() erase to plain variables plus minimal direct DOM updates with zero shared runtime.',
          triggers: 'Counters, drawers, tabs, copy buttons',
        },
        {
          badge: 'Tier 3',
          size: '~3.7 KB gzip',
          title: 'Lazy Proxy Kernel',
          description:
            'Deep objects, arrays, Map/Set, watch/watchEffect, or external useXxx composables share a single zero-dependency reactive kernel.',
          triggers: 'Dynamic lists, forms, stores, DOM observers',
        },
      ],
    },
  },
}

export function getFrameworkUi(locale: string): FrameworkUiMessages {
  return locale === 'en' ? FRAMEWORK_UI.en : FRAMEWORK_UI.zh
}
