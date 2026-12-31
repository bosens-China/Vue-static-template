import type { HomeLocale } from './links.js'

export interface EcosystemSiteItem {
  id: 'home' | 'framework' | 'lulu' | 'hooks'
  title: string
  subtitle: string
  hrefKey: 'home' | 'framework' | 'lulu' | 'hooks'
  current?: boolean
}

export interface ShellCopy {
  brandShort: string
  brandTail: string
  navAria: string
  navHome: string
  ecosystemLabel: string
  ecosystemAria: string
  currentSiteBadge: string
  ecosystemSites: readonly EcosystemSiteItem[]
  navFramework: string
  navLulu: string
  navHooks: string
  switchLocaleLabel: string
  switchLocaleAria: string
  themeAria: string
  githubAria: string
  footerAria: string
  licenseLabel: string
}

const SHELL_COPY: Record<HomeLocale, ShellCopy> = {
  zh: {
    brandShort: 'Vue Static',
    brandTail: ' Template',
    navAria: '子站导航',
    navHome: '首页',
    ecosystemLabel: '友情链接',
    ecosystemAria: '切换文档站点',
    currentSiteBadge: '当前站点',
    ecosystemSites: [
      {
        id: 'home',
        title: '总门户',
        subtitle: '产品总览与跨站导航',
        hrefKey: 'home',
        current: true,
      },
      {
        id: 'framework',
        title: '核心框架',
        subtitle: '指南、API 参考与在线游乐场',
        hrefKey: 'framework',
      },
      {
        id: 'lulu',
        title: 'LuLu UI',
        subtitle: '零 VDOM Vue 3 组件库',
        hrefKey: 'lulu',
      },
      {
        id: 'hooks',
        title: 'Hooks',
        subtitle: '轻量浏览器组合式函数与状态库',
        hrefKey: 'hooks',
      },
    ],
    navFramework: '核心框架',
    navLulu: 'LuLu UI',
    navHooks: 'Hooks',
    switchLocaleLabel: 'EN',
    switchLocaleAria: 'Switch to English',
    themeAria: '切换深浅色主题',
    githubAria: '在 GitHub 查看源码',
    footerAria: '页脚导航',
    licenseLabel: 'MIT License',
  },
  en: {
    brandShort: 'Vue Static',
    brandTail: ' Template',
    navAria: 'Documentation sites',
    navHome: 'Home',
    ecosystemLabel: 'Ecosystem',
    ecosystemAria: 'Switch documentation site',
    currentSiteBadge: 'Current',
    ecosystemSites: [
      {
        id: 'home',
        title: 'Portal Home',
        subtitle: 'Product overview & site directory',
        hrefKey: 'home',
        current: true,
      },
      {
        id: 'framework',
        title: 'Framework',
        subtitle: 'Guide, API reference & online playground',
        hrefKey: 'framework',
      },
      {
        id: 'lulu',
        title: 'LuLu UI',
        subtitle: 'Zero-VDOM Vue 3 component library',
        hrefKey: 'lulu',
      },
      {
        id: 'hooks',
        title: 'Hooks',
        subtitle: 'Lightweight browser composables & store',
        hrefKey: 'hooks',
      },
    ],
    navFramework: 'Framework',
    navLulu: 'LuLu UI',
    navHooks: 'Hooks',
    switchLocaleLabel: '中文',
    switchLocaleAria: '切换到中文',
    themeAria: 'Toggle color theme',
    githubAria: 'View source on GitHub',
    footerAria: 'Footer navigation',
    licenseLabel: 'MIT License',
  },
}

export function getShellCopy(locale: HomeLocale): ShellCopy {
  return SHELL_COPY[locale]
}
