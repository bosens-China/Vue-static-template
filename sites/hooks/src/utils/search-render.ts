import type { Locale, SearchIndexItem } from '@/data/types'

export function getHooksQuickLinks(locale: Locale): SearchIndexItem[] {
  const isEn = locale === 'en'
  const p = isEn ? 'en/hooks/' : 'hooks/'
  const fw = isEn ? 'en/framework/' : 'framework/'
  const lulu = isEn ? 'en/lulu/' : 'lulu/'
  return [
    {
      id: `${p}overview.html`,
      title: isEn ? 'Overview & Architecture' : '总览与响应式架构',
      subtitle: isEn ? 'Guide · Install & import rules' : '指南 · 安装与导入约定',
      group: isEn ? 'Quick Start' : '快速开始',
      keywords: 'overview install architecture',
    },
    {
      id: `${p}define-store.html`,
      title: 'defineStore',
      subtitle: isEn ? 'Store · Cross-page sync & anti-flash' : '共享 Store · 跨页同步与防闪烁',
      group: 'Hooks',
      keywords: 'store persist htmlAttrs',
    },
    {
      id: `${p}use-local-storage.html`,
      title: 'useLocalStorage',
      subtitle: isEn ? 'State · Persistent Web Storage ref' : '状态 · Web Storage 持久化 Ref',
      group: 'Hooks',
      keywords: 'localstorage persist',
    },
    {
      id: `${p}use-async-action.html`,
      title: 'useAsyncAction',
      subtitle: isEn ? 'Async · AbortSignal race protection' : '异步 · AbortSignal 竞态保护',
      group: 'Hooks',
      keywords: 'async fetch abort',
    },
    {
      id: `${fw}docs/introduction.html`,
      title: isEn ? 'Framework Docs ↗' : '核心框架文档 ↗',
      subtitle: isEn ? 'External · Guides & API Reference' : '跨站 · 指南与 API 参考',
      group: isEn ? 'Other Sites' : '其他站点',
      keywords: 'framework docs api',
      external: true,
    },
    {
      id: `${lulu}`,
      title: isEn ? 'LuLu UI ↗' : 'LuLu UI 组件库 ↗',
      subtitle: isEn ? 'External · Zero-VDOM SFC library' : '跨站 · 零 VDOM 组件库',
      group: isEn ? 'Other Sites' : '其他站点',
      keywords: 'lulu ui components',
      external: true,
    },
  ]
}

export function renderSearchList(
  container: HTMLElement,
  items: readonly SearchIndexItem[],
  onHover: (idx: number) => void,
  onSelect: (item: SearchIndexItem) => void,
): void {
  container.replaceChildren()
  let lastGroup = ''

  items.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      lastGroup = item.group
      const groupEl = document.createElement('div')
      groupEl.className = 'hk-ds-group'
      groupEl.textContent = item.group
      container.appendChild(groupEl)
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = idx === 0 ? 'hk-sr-item is-active' : 'hk-sr-item'
    btn.setAttribute('role', 'option')
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false')

    const titleEl = document.createElement('span')
    titleEl.className = 'hk-sr-title'
    titleEl.textContent = item.title

    const subEl = document.createElement('span')
    subEl.className = 'hk-sr-sub'
    subEl.textContent = item.subtitle

    btn.append(titleEl, subEl)
    btn.addEventListener('mouseenter', () => onHover(idx))
    btn.addEventListener('click', () => onSelect(item))
    container.appendChild(btn)
  })
}
