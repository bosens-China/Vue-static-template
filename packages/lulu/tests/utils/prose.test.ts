import { describe, expect, it } from 'vitest'
import { initProseCodeCopy, initProseImageZoom } from '../../src/utils/prose.js'

function restoreDescriptor(
  target: object,
  key: string,
  desc: PropertyDescriptor | undefined,
): void {
  if (desc) {
    Object.defineProperty(target, key, desc)
  } else {
    delete (target as Record<string, unknown>)[key]
  }
}

class FakeNode {
  tagName: string
  id = ''
  className = ''
  textContent = ''
  type = ''
  src = ''
  alt = ''
  hidden = false
  open = false
  dataset: Record<string, string> = {}
  style: Record<string, string> = {}
  attrs = new Map<string, string>()
  children: FakeNode[] = []
  parentNode: FakeNode | null = null
  listeners = new Map<string, Array<(e: Event) => unknown>>()

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase()
  }

  get currentSrc() {
    return this.src
  }

  setAttribute(k: string, v: string) {
    this.attrs.set(k, v)
    if (k === 'id') this.id = v
    if (k === 'class') this.className = v
    if (k === 'alt') this.alt = v
    if (k === 'src') this.src = v
  }

  getAttribute(k: string) {
    return this.attrs.get(k) ?? null
  }

  hasAttribute(k: string) {
    return this.attrs.has(k)
  }

  appendChild(child: FakeNode) {
    if (child.parentNode) {
      child.parentNode.children = child.parentNode.children.filter((c) => c !== child)
    }
    child.parentNode = this
    this.children.push(child)
    return child
  }

  insertBefore(node: FakeNode, ref: FakeNode) {
    node.parentNode = this
    const idx = this.children.indexOf(ref)
    if (idx === -1) {
      this.children.push(node)
    } else {
      this.children.splice(idx, 0, node)
    }
    return node
  }

  addEventListener(type: string, fn: (e: Event) => unknown) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, fn: (e: Event) => unknown) {
    const list = this.listeners.get(type) ?? []
    this.listeners.set(
      type,
      list.filter((item) => item !== fn),
    )
  }

  dispatch(type: string, target: FakeNode = this) {
    const event = { type, target } as unknown as Event
    for (const fn of this.listeners.get(type) ?? []) {
      fn(event)
    }
  }

  matchesSelector(sel: string): boolean {
    const parts = sel.split(',').map((s) => s.trim())
    return parts.some((p) => {
      if (p.startsWith('#')) return this.id === p.slice(1)
      if (p.startsWith('.')) return this.className.split(/\s+/).includes(p.slice(1))
      const attrMatch = /^([a-z0-9]+)?\[([^\]]+)\]$/i.exec(p)
      if (attrMatch) {
        const tag = attrMatch[1]?.toUpperCase()
        if (tag && this.tagName !== tag) return false
        return this.hasAttribute(attrMatch[2])
      }
      return this.tagName === p.toUpperCase()
    })
  }

  closest(sel: string): FakeNode | null {
    if (this.matchesSelector(sel)) return this
    let cur: FakeNode | null = this.parentNode
    while (cur) {
      if (cur.matchesSelector(sel)) return cur
      cur = cur.parentNode
    }
    return null
  }

  querySelectorAll(sel: string): FakeNode[] {
    const result: FakeNode[] = []
    const visit = (node: FakeNode) => {
      for (const child of node.children) {
        if (child.matchesSelector(sel)) result.push(child)
        visit(child)
      }
    }
    visit(this)
    return result
  }

  querySelector(sel: string): FakeNode | null {
    if (!sel.includes(',') && sel.includes(' ')) {
      const [first, rest] = sel.split(/\s+/, 2)
      for (const node of this.querySelectorAll(first)) {
        const found = node.querySelector(rest)
        if (found) return found
      }
      return null
    }
    return this.querySelectorAll(sel)[0] ?? null
  }

  showModal() {
    this.open = true
  }

  close() {
    this.open = false
    this.dispatch('close')
  }

  focus() {}
}

describe('prose utils', () => {
  it('decorates bare <pre>, copies code on delegated click, and cleans up', async () => {
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

    let copied = ''
    const body = new FakeNode('body')
    const root = new FakeNode('div')
    const pre = new FakeNode('pre')
    const code = new FakeNode('code')
    code.textContent = 'const answer = 42'
    pre.appendChild(code)
    root.appendChild(pre)
    body.appendChild(root)

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (text: string) => {
            copied = text
          },
        },
      },
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        body,
        createElement: (tag: string) => new FakeNode(tag),
        createElementNS: (_ns: string, tag: string) => new FakeNode(tag),
        getElementById: (id: string) => body.querySelector(`#${id}`),
      },
    })

    try {
      const cleanup = initProseCodeCopy(root as unknown as HTMLElement)
      const wrap = root.querySelector('.lu-code-wrap')
      expect(wrap).toBeTruthy()
      const btn = wrap?.querySelector('button[data-lu-copy]')
      expect(btn).toBeTruthy()
      expect(btn?.querySelector('.lu-code-copy-icon--copy')?.getAttribute('width')).toBe('14')
      expect(btn?.querySelector('.lu-code-copy-icon--check')?.getAttribute('width')).toBe('14')

      root.dispatch('click', btn!)
      await new Promise((r) => setTimeout(r, 10))
      expect(copied).toBe('const answer = 42')
      expect(btn?.dataset.copied).toBe('true')
      expect(btn?.querySelector('.lu-code-copy-label')?.textContent).toBe('已复制')

      cleanup()
      expect((root.listeners.get('click') ?? []).length).toBe(0)
    } finally {
      restoreDescriptor(globalThis, 'document', prevDoc)
      restoreDescriptor(globalThis, 'navigator', prevNav)
    }
  })

  it('opens native dialog lightbox with figcaption/alt and skips data-no-zoom', () => {
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')

    const body = new FakeNode('body')
    const root = new FakeNode('article')
    const figure = new FakeNode('figure')
    const img = new FakeNode('img')
    img.setAttribute('src', 'https://example.com/photo.png')
    img.setAttribute('alt', 'Fallback alt')
    const caption = new FakeNode('figcaption')
    caption.textContent = 'Figure caption'
    figure.appendChild(img)
    figure.appendChild(caption)

    const noZoomImg = new FakeNode('img')
    noZoomImg.setAttribute('src', 'https://example.com/icon.png')
    noZoomImg.setAttribute('data-no-zoom', '')

    root.appendChild(figure)
    root.appendChild(noZoomImg)
    body.appendChild(root)

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        body,
        createElement: (tag: string) => new FakeNode(tag),
        getElementById: (id: string) => body.querySelector(`#${id}`),
      },
    })

    try {
      const cleanup = initProseImageZoom(root as unknown as HTMLElement)
      expect(img.getAttribute('data-lu-zoomable')).toBe('true')
      expect(noZoomImg.getAttribute('data-lu-zoomable')).toBeNull()

      root.dispatch('click', noZoomImg)
      expect(body.querySelector('#lu-prose-lightbox')).toBeNull()

      root.dispatch('click', img)
      const dialog = body.querySelector('#lu-prose-lightbox')
      expect(dialog && dialog.open).toBe(true)
      expect(dialog?.querySelector('.lu-lightbox-img')?.src).toBe('https://example.com/photo.png')
      expect(dialog?.querySelector('.lu-lightbox-caption')?.textContent).toBe('Figure caption')

      dialog?.dispatch('pointerdown', dialog)
      dialog?.dispatch('click', dialog)
      expect(dialog?.open).toBe(false)

      cleanup()
      expect((root.listeners.get('click') ?? []).length).toBe(0)
    } finally {
      restoreDescriptor(globalThis, 'document', prevDoc)
    }
  })
})
