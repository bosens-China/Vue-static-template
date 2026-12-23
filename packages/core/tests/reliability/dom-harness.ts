import {
  cloneMiniNode,
  parseHtmlIntoTarget,
  queryMiniDescendants,
  serializeMiniNodeOuterHtml,
} from './helpers/dom-query.js'

export interface MiniEvent {
  type: string
  target: MiniNode | null
  currentTarget: MiniNode | null
  defaultPrevented: boolean
  propagationStopped: boolean
  preventDefault(): void
  stopPropagation(): void
}

interface ListenerRecord {
  fn: (ev: MiniEvent) => void
  once: boolean
}

const makeMiniNode = (d: MiniDocument, t: number, tag: string, txt = ''): MiniNode =>
  new MiniNode(d, t, tag, txt)

export class MiniNode {
  nodeType: number
  tagName: string
  ownerDocument: MiniDocument
  parentNode: MiniNode | null = null
  childNodes: MiniNode[] = []
  domMoveCount = 0
  attrWriteCount = 0
  valueWriteCount = 0
  textWriteCount = 0
  private _text = ''
  private _value = ''
  private _checked = false
  private _selected = false
  private _content: MiniNode | null = null
  selectionStart = 0
  selectionEnd = 0
  readonly attrs = new Map<string, string>()
  private readonly listeners = new Map<string, ListenerRecord[]>()
  readonly style: Record<string, string>

  constructor(doc: MiniDocument, nodeType: number, tagName: string, text = '') {
    this.ownerDocument = doc
    this.nodeType = nodeType
    this.tagName = tagName.toUpperCase()
    this._text = text
    this.style = new Proxy<Record<string, string>>(
      {},
      {
        get: (t, k: string) => t[k] ?? '',
        set: (t, k: string, v: string) => {
          if (!v) delete t[k]
          else t[k] = String(v)
          this.syncStyleAttrFromObj(t)
          return true
        },
      },
    )
  }

  private syncStyleAttrFromObj(t: Record<string, string>): void {
    const parts = Object.entries(t)
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => `${k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: ${v}`)
    if (parts.length > 0) this.attrs.set('style', parts.join('; '))
    else this.attrs.delete('style')
  }

  private syncStyleObjFromAttr(raw: string | null): void {
    for (const k of Object.keys(this.style)) delete (this.style as Record<string, unknown>)[k]
    if (!raw) return
    for (const seg of raw.split(';')) {
      const idx = seg.indexOf(':')
      if (idx === -1) continue
      const prop = seg
        .slice(0, idx)
        .trim()
        .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
      const val = seg.slice(idx + 1).trim()
      if (prop && val) (this.style as Record<string, string>)[prop] = val
    }
  }

  get children(): MiniNode[] {
    return this.childNodes.filter((c) => c.nodeType === 1)
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null
  }

  get firstElementChild(): MiniNode | null {
    return this.children[0] ?? null
  }

  get content(): MiniNode {
    if (!this._content) this._content = new MiniNode(this.ownerDocument, 11, '#FRAGMENT')
    return this._content
  }

  cloneNode(deep = false): MiniNode {
    return cloneMiniNode(this, deep, makeMiniNode)
  }

  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null
    const list = this.parentNode.childNodes
    const idx = list.indexOf(this)
    return idx >= 0 && idx + 1 < list.length ? list[idx + 1]! : null
  }

  get textContent(): string {
    if (this.nodeType === 3 || this.nodeType === 8) return this._text
    return this.childNodes.map((c) => (c.nodeType === 8 ? '' : c.textContent)).join('')
  }

  set textContent(val: string) {
    this.textWriteCount++
    const str = String(val ?? '')
    if (this.nodeType === 3 || this.nodeType === 8) {
      this._text = str
      return
    }
    for (const c of this.childNodes) this.detachSubtreeFocus(c)
    this.childNodes = str ? [new MiniNode(this.ownerDocument, 3, '#TEXT', str)] : []
    if (this.childNodes[0]) this.childNodes[0].parentNode = this
    if (this.tagName === 'TEXTAREA') this._value = str
  }

  get innerHTML(): string {
    return this.childNodes.map((c) => c.outerHTML).join('')
  }

  set innerHTML(html: string) {
    if (this.tagName === 'TEMPLATE') {
      this.content.innerHTML = html
      return
    }
    for (const c of this.childNodes) this.detachSubtreeFocus(c)
    this.childNodes = []
    parseHtmlIntoTarget(this.ownerDocument, this, String(html ?? ''), makeMiniNode)
  }

  get outerHTML(): string {
    return serializeMiniNodeOuterHtml(this, this._text)
  }

  get value(): string {
    if (this.tagName === 'SELECT') {
      const sel = this.options.find((o) => o.selected)
      return sel ? sel.value : this._value
    }
    if (this.tagName === 'OPTION') return this.attrs.get('value') ?? this.textContent
    return this._value
  }

  set value(v: string) {
    this.valueWriteCount++
    const str = String(v ?? '')
    this._value = str
    this.selectionStart = str.length
    this.selectionEnd = str.length
    if (this.tagName === 'SELECT') {
      for (const opt of this.options) opt.selected = opt.value === str
    }
  }

  get checked(): boolean {
    return this._checked
  }

  set checked(v: boolean) {
    this._checked = Boolean(v)
  }

  get selected(): boolean {
    return this._selected
  }

  set selected(v: boolean) {
    this._selected = Boolean(v)
  }

  get options(): MiniNode[] {
    const out: MiniNode[] = []
    const walk = (n: MiniNode): void => {
      for (const c of n.children) {
        if (c.tagName === 'OPTION') out.push(c)
        else walk(c)
      }
    }
    walk(this)
    return out
  }

  setSelectionRange(start: number, end: number): void {
    this.selectionStart = start
    this.selectionEnd = end
  }

  focus(): void {
    this.ownerDocument.activeElement = this
  }

  blur(): void {
    if (this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body
    }
  }

  private detachSubtreeFocus(node: MiniNode): void {
    node.parentNode = null
    const check = (n: MiniNode): void => {
      if (this.ownerDocument.activeElement === n) {
        this.ownerDocument.activeElement = this.ownerDocument.body
      }
      for (const c of n.childNodes) check(c)
    }
    check(node)
  }

  setAttribute(name: string, value: string): void {
    this.attrWriteCount++
    const str = String(value)
    this.attrs.set(name, str)
    if (name === 'value' && this.valueWriteCount === 0) this._value = str
    if (name === 'checked') this._checked = true
    if (name === 'selected') this._selected = true
    if (name === 'style') this.syncStyleObjFromAttr(str)
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null
  }

  hasAttribute(name: string): boolean {
    return this.attrs.has(name)
  }

  removeAttribute(name: string): void {
    this.attrWriteCount++
    this.attrs.delete(name)
    if (name === 'checked') this._checked = false
    if (name === 'selected') this._selected = false
    if (name === 'style') this.syncStyleObjFromAttr(null)
  }

  toggleAttribute(name: string, force?: boolean): boolean {
    const next = force !== undefined ? Boolean(force) : !this.attrs.has(name)
    if (next) this.setAttribute(name, '')
    else this.removeAttribute(name)
    return next
  }

  appendChild(child: MiniNode): MiniNode {
    return this.insertBefore(child, null)
  }

  removeChild(child: MiniNode): MiniNode {
    const idx = this.childNodes.indexOf(child)
    if (idx !== -1) {
      this.childNodes.splice(idx, 1)
      this.detachSubtreeFocus(child)
    }
    return child
  }

  insertBefore(node: MiniNode, refNode: MiniNode | null): MiniNode {
    if (node.nodeType === 11) {
      for (const c of [...node.childNodes]) this.insertBefore(c, refNode)
      return node
    }
    if (node.parentNode) {
      if (node.parentNode === this) node.domMoveCount++
      const oldIdx = node.parentNode.childNodes.indexOf(node)
      if (oldIdx !== -1) node.parentNode.childNodes.splice(oldIdx, 1)
    }
    node.parentNode = this
    if (!refNode) {
      this.childNodes.push(node)
    } else {
      const refIdx = this.childNodes.indexOf(refNode)
      this.childNodes.splice(refIdx === -1 ? this.childNodes.length : refIdx, 0, node)
    }
    return node
  }

  replaceChildren(...incoming: MiniNode[]): void {
    for (const c of this.childNodes) this.detachSubtreeFocus(c)
    this.childNodes = []
    for (const item of incoming) this.appendChild(item)
  }

  addEventListener(type: string, fn: (ev: MiniEvent) => void, opts?: { once?: boolean }): void {
    const list = this.listeners.get(type) ?? []
    list.push({ fn, once: Boolean(opts?.once) })
    this.listeners.set(type, list)
  }

  dispatchEvent(type: string): MiniEvent {
    const ev: MiniEvent = {
      type,
      target: this,
      currentTarget: this,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() {
        this.defaultPrevented = true
      },
      stopPropagation() {
        this.propagationStopped = true
      },
    }
    const list = [...(this.listeners.get(type) ?? [])]
    const kept = (this.listeners.get(type) ?? []).filter((r) => !r.once)
    this.listeners.set(type, kept)
    for (const rec of list) rec.fn(ev)
    return ev
  }

  click(): MiniEvent {
    if (this.tagName === 'INPUT' && this.attrs.get('type') === 'checkbox') {
      this._checked = !this._checked
      this.dispatchEvent('change')
    } else if (this.tagName === 'INPUT' && this.attrs.get('type') === 'radio') {
      this._checked = true
      this.dispatchEvent('change')
    }
    return this.dispatchEvent('click')
  }

  typeInput(nextVal: string, cursorPos?: number): void {
    this._value = nextVal
    const pos = cursorPos ?? nextVal.length
    this.selectionStart = pos
    this.selectionEnd = pos
    this.dispatchEvent('input')
  }

  querySelector(selector: string): MiniNode | null {
    return queryMiniDescendants(this, selector)[0] ?? null
  }

  querySelectorAll(selector: string): MiniNode[] {
    return queryMiniDescendants(this, selector)
  }
}

export class MiniDocument {
  body: MiniNode
  documentElement: MiniNode
  activeElement: MiniNode
  createElementCalls = 0

  constructor(html = '') {
    this.documentElement = new MiniNode(this, 1, 'html')
    this.body = new MiniNode(this, 1, 'body')
    this.documentElement.appendChild(this.body)
    this.activeElement = this.body
    parseHtmlIntoTarget(this, this.body, html, makeMiniNode)
  }

  querySelector(sel: string): MiniNode | null {
    return this.body.querySelector(sel)
  }

  querySelectorAll(sel: string): MiniNode[] {
    return this.body.querySelectorAll(sel)
  }

  createElement(tag: string): MiniNode {
    this.createElementCalls++
    return new MiniNode(this, 1, tag)
  }

  createElementNS(_ns: string, tag: string): MiniNode {
    this.createElementCalls++
    return new MiniNode(this, 1, tag)
  }

  createTextNode(text: string): MiniNode {
    return new MiniNode(this, 3, '#TEXT', text)
  }

  createComment(text: string): MiniNode {
    return new MiniNode(this, 8, '#COMMENT', text)
  }

  createDocumentFragment(): MiniNode {
    return new MiniNode(this, 11, '#FRAGMENT')
  }
}
