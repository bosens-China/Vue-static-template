export interface SearchDisplayItem {
  id: string
  title: string
  subtitle?: string
  group: string
  keywords?: string
}

const HASH_PATHS = ['M4 9h16', 'M4 15h16', 'M10 3 8 21', 'M16 3l-2 18'] as const
const DOC_PATHS = [
  'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
  'M14 2v6h6',
] as const

export function getFrameworkQuickLinks(locale: string): SearchDisplayItem[] {
  const isEn = locale === 'en'
  const prefix = isEn ? 'en/framework/' : 'framework/'
  const group = isEn ? 'Quick Links' : '快捷入口'
  if (isEn) {
    return [
      {
        id: `${prefix}docs/introduction.html`,
        title: 'Design Philosophy & Package Guide',
        subtitle: 'Guide › Getting Started',
        group,
      },
      {
        id: `${prefix}docs/quick-start.html`,
        title: 'Quick Start',
        subtitle: 'Guide › Getting Started',
        group,
      },
      {
        id: `${prefix}docs/reactivity.html`,
        title: 'Reactivity & Composables',
        subtitle: 'Guide › Core Guide',
        group,
      },
      {
        id: `${prefix}api/index.html`,
        title: 'API Reference Dictionary',
        subtitle: 'API › Filter all public symbols',
        group,
      },
      {
        id: `${prefix}playground/index.html`,
        title: 'Live Playground',
        subtitle: 'Browser Core › Compile & preview SFCs',
        group,
      },
      {
        id: `${prefix}docs/troubleshooting.html`,
        title: 'Compile Limits & Error Reference',
        subtitle: 'Troubleshooting › Error codes & fixes',
        group,
      },
    ]
  }
  return [
    {
      id: `${prefix}docs/introduction.html`,
      title: '设计初衷和选包指南',
      subtitle: '指南 › 快速开始',
      group,
    },
    {
      id: `${prefix}docs/quick-start.html`,
      title: '快速上手',
      subtitle: '指南 › 快速开始',
      group,
    },
    {
      id: `${prefix}docs/reactivity.html`,
      title: '轻响应式与组合式函数',
      subtitle: '指南 › 核心指南',
      group,
    },
    {
      id: `${prefix}api/index.html`,
      title: 'API 符号字典索引',
      subtitle: 'API › 按模块实时筛选公开符号',
      group,
    },
    {
      id: `${prefix}playground/index.html`,
      title: '在线游乐场',
      subtitle: '游乐场 › 浏览器内实时编译与 dist/ 预览',
      group,
    },
    {
      id: `${prefix}docs/troubleshooting.html`,
      title: '编译边界与错误码速查',
      subtitle: '排错与限制 › 错误码与修复方式',
      group,
    },
  ]
}

function makeSvg(paths: readonly string[], size: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.75')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path')
    p.setAttribute('d', d)
    svg.appendChild(p)
  }
  return svg
}

function appendHighlighted(parent: HTMLElement, text: string, query: string) {
  if (!query) {
    parent.textContent = text
    return
  }
  const idx = text.toLowerCase().indexOf(query)
  if (idx === -1) {
    parent.textContent = text
    return
  }
  if (idx > 0) parent.appendChild(document.createTextNode(text.slice(0, idx)))
  const mark = document.createElement('mark')
  mark.textContent = text.slice(idx, idx + query.length)
  parent.appendChild(mark)
  if (idx + query.length < text.length) {
    parent.appendChild(document.createTextNode(text.slice(idx + query.length)))
  }
}

export function renderFrameworkSearchList(
  box: HTMLElement,
  items: readonly SearchDisplayItem[],
  query: string,
  onHover: (idx: number) => void,
  onSelect: (item: SearchDisplayItem) => void,
) {
  const frag = document.createDocumentFragment()
  let lastGroup = ''
  items.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      lastGroup = item.group
      const heading = document.createElement('div')
      heading.className = 'fw-sr-group'
      heading.textContent = item.group
      frag.appendChild(heading)
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = idx === 0 ? 'fw-sr-item is-active' : 'fw-sr-item'
    btn.setAttribute('role', 'option')
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false')

    const icon = document.createElement('span')
    icon.className = 'fw-sr-icon'
    icon.appendChild(makeSvg(item.id.includes('#') ? HASH_PATHS : DOC_PATHS, 15))
    btn.appendChild(icon)

    const main = document.createElement('span')
    main.className = 'fw-sr-main'
    const title = document.createElement('span')
    title.className = 'fw-sr-title'
    appendHighlighted(title, item.title, query)
    main.appendChild(title)

    const sub = document.createElement('span')
    sub.className = 'fw-sr-sub'
    sub.textContent = item.subtitle
      ? query
        ? `${item.group} › ${item.subtitle}`
        : item.subtitle
      : item.group
    main.appendChild(sub)
    btn.appendChild(main)

    const enter = document.createElement('kbd')
    enter.className = 'fw-sr-enter'
    enter.setAttribute('aria-hidden', 'true')
    enter.textContent = '↵'
    btn.appendChild(enter)

    btn.addEventListener('mouseenter', () => onHover(idx))
    btn.addEventListener('click', () => onSelect(item))
    frag.appendChild(btn)
  })
  box.replaceChildren(frag)
}
