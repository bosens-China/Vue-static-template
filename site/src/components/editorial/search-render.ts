export interface EditorialSearchItem {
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

export function getEditorialQuickLinks(locale: string): EditorialSearchItem[] {
  if (locale === 'en') {
    const group = 'Quick Links'
    return [
      {
        id: 'en/hooks/overview.html',
        title: 'Overview & Architecture',
        subtitle: 'Hooks › @vue-static-template/use',
        group,
      },
      {
        id: 'en/hooks/store.html',
        title: 'defineStore & Persistence',
        subtitle: 'Hooks › Cross-page store & anti-FOUC',
        group,
      },
      {
        id: 'en/hooks/state-and-async.html',
        title: 'State & Async Helpers',
        subtitle: 'Hooks › Debounce, throttle & async state',
        group,
      },
      {
        id: 'en/hooks/dom.html',
        title: 'DOM Events & Observers',
        subtitle: 'Hooks › Media query, resize & intersection',
        group,
      },
      {
        id: 'en/docs/introduction.html',
        title: 'Framework Guide',
        subtitle: 'Guide › Vue Static Template overview',
        group,
      },
      {
        id: 'en/api/index.html',
        title: 'API Reference',
        subtitle: 'API › All packages & compiler macros',
        group,
      },
    ]
  }
  const group = '快捷入口'
  return [
    {
      id: 'hooks/overview.html',
      title: '总览与响应式架构',
      subtitle: 'Hooks › @vue-static-template/use',
      group,
    },
    {
      id: 'hooks/store.html',
      title: 'defineStore 与首屏防闪烁',
      subtitle: 'Hooks › 跨页持久化状态管理',
      group,
    },
    {
      id: 'hooks/state-and-async.html',
      title: '状态管理与异步工具',
      subtitle: 'Hooks › 防抖、节流与异步请求',
      group,
    },
    {
      id: 'hooks/dom.html',
      title: 'DOM 副作用、事件与观察器',
      subtitle: 'Hooks › 媒体查询与元素观察器',
      group,
    },
    {
      id: 'docs/introduction.html',
      title: '核心框架指南',
      subtitle: '指南 › 设计初衷与选包指南',
      group,
    },
    {
      id: 'api/index.html',
      title: 'API 参考索引',
      subtitle: 'API › 全量符号与宏字典',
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
  svg.setAttribute('stroke-width', '1.8')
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

export function renderEditorialSearchList(
  box: HTMLElement,
  items: readonly EditorialSearchItem[],
  query: string,
  onHover: (idx: number) => void,
  onSelect: (item: EditorialSearchItem) => void,
) {
  const frag = document.createDocumentFragment()
  let lastGroup = ''
  items.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      lastGroup = item.group
      const heading = document.createElement('div')
      heading.className = 'ed-sr-group'
      heading.textContent = item.group
      frag.appendChild(heading)
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = idx === 0 ? 'ed-sr-item is-active' : 'ed-sr-item'
    btn.setAttribute('role', 'option')
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false')

    const icon = document.createElement('span')
    icon.className = 'ed-sr-icon'
    icon.appendChild(makeSvg(item.id.includes('#') ? HASH_PATHS : DOC_PATHS, 16))
    btn.appendChild(icon)

    const main = document.createElement('span')
    main.className = 'ed-sr-main'
    const title = document.createElement('span')
    title.className = 'ed-sr-title'
    appendHighlighted(title, item.title, query)
    main.appendChild(title)

    const sub = document.createElement('span')
    sub.className = 'ed-sr-sub'
    sub.textContent = item.subtitle
      ? query
        ? `${item.group} › ${item.subtitle}`
        : item.subtitle
      : item.group
    main.appendChild(sub)
    btn.appendChild(main)

    const enter = document.createElement('kbd')
    enter.className = 'ed-sr-enter'
    enter.setAttribute('aria-hidden', 'true')
    enter.textContent = '↵'
    btn.appendChild(enter)

    btn.addEventListener('mouseenter', () => onHover(idx))
    btn.addEventListener('click', () => onSelect(item))
    frag.appendChild(btn)
  })
  box.replaceChildren(frag)
}
