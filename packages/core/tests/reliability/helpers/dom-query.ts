import { parseDocument } from 'htmlparser2'
import type { ChildNode as HtmlChild, Document as HtmlDoc, Element as HtmlEl } from 'domhandler'
import type { MiniDocument, MiniNode } from '../dom-harness.js'

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
])

export function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function serializeMiniNodeOuterHtml(node: MiniNode, rawText: string): string {
  if (node.nodeType === 3) return escapeHtmlText(rawText)
  if (node.nodeType === 8) return `<!--${rawText}-->`
  if (node.nodeType === 11) return node.innerHTML
  const lower = node.tagName.toLowerCase()
  const attrStr = [...node.attrs.entries()]
    .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${v.replace(/"/g, '&quot;')}"`))
    .join('')
  if (VOID_TAGS.has(lower)) return `<${lower}${attrStr}>`
  return `<${lower}${attrStr}>${node.innerHTML}</${lower}>`
}

export function matchesSimpleSelector(el: MiniNode, sel: string): boolean {
  if (sel.startsWith('#')) return el.attrs.get('id') === sel.slice(1)
  if (sel.startsWith('.')) return (el.attrs.get('class') ?? '').split(/\s+/).includes(sel.slice(1))
  const attrMatch = /^([a-zA-Z0-9-]*)?\[([a-zA-Z0-9:-]+)(?:="((?:\\.|[^"\\])*)")?\]$/.exec(sel)
  if (attrMatch) {
    const [, tag, attr, rawVal] = attrMatch
    if (tag && el.tagName !== tag.toUpperCase()) return false
    if (!el.attrs.has(attr!)) return false
    if (rawVal === undefined) return true
    return el.attrs.get(attr!) === rawVal.replace(/\\"/g, '"')
  }
  return el.tagName === sel.toUpperCase()
}

export function queryMiniDescendants(root: MiniNode, selector: string): MiniNode[] {
  const parts = selector.trim().split(/\s+/).filter(Boolean)
  let candidates: MiniNode[] = []
  const collectAll = (n: MiniNode): void => {
    for (const c of n.children) {
      candidates.push(c)
      collectAll(c)
    }
  }
  collectAll(root)
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!
    candidates = candidates.filter((el) => matchesSimpleSelector(el, part))
    if (i + 1 < parts.length) {
      const desc = new Set<MiniNode>()
      const walk = (n: MiniNode): void => {
        for (const c of n.children) {
          desc.add(c)
          walk(c)
        }
      }
      for (const c of candidates) walk(c)
      candidates = [...desc]
    }
  }
  return candidates
}

export function convertHtmlChildNode(
  doc: MiniDocument,
  node: HtmlChild,
  makeNode: (d: MiniDocument, t: number, tag: string, txt?: string) => MiniNode,
): MiniNode | null {
  if (node.type === 'text') return makeNode(doc, 3, '#TEXT', node.data)
  if (node.type === 'comment') return makeNode(doc, 8, '#COMMENT', node.data)
  if (node.type === 'tag' || node.type === 'script' || node.type === 'style') {
    const htmlEl = node as HtmlEl
    const el = makeNode(doc, 1, htmlEl.name)
    for (const [k, v] of Object.entries(htmlEl.attribs ?? {})) el.setAttribute(k, v)
    el.attrWriteCount = 0
    if (htmlEl.name.toLowerCase() !== 'template') {
      for (const c of htmlEl.children ?? []) {
        const child = convertHtmlChildNode(doc, c, makeNode)
        if (child) el.appendChild(child)
      }
    }
    if (el.tagName === 'TEXTAREA') el.typeInput(el.textContent)
    return el
  }
  return null
}

export function parseHtmlIntoTarget(
  doc: MiniDocument,
  target: MiniNode,
  html: string,
  makeNode: (d: MiniDocument, t: number, tag: string, txt?: string) => MiniNode,
): void {
  const parsed: HtmlDoc = parseDocument(html, { decodeEntities: true })
  for (const c of parsed.children) {
    const converted = convertHtmlChildNode(doc, c, makeNode)
    if (converted) target.appendChild(converted)
  }
}

export function syncStyleAttrFromObj(attrs: Map<string, string>, t: Record<string, string>): void {
  const parts = Object.entries(t)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}: ${v}`)
  if (parts.length > 0) attrs.set('style', parts.join('; '))
  else attrs.delete('style')
}

export function syncStyleObjFromAttr(style: Record<string, string>, raw: string | null): void {
  for (const k of Object.keys(style)) delete (style as Record<string, unknown>)[k]
  if (!raw) return
  for (const seg of raw.split(';')) {
    const idx = seg.indexOf(':')
    if (idx === -1) continue
    const prop = seg
      .slice(0, idx)
      .trim()
      .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    const val = seg.slice(idx + 1).trim()
    if (prop && val) style[prop] = val
  }
}

export function cloneMiniNode(
  node: MiniNode,
  deep: boolean,
  makeNode: (d: MiniDocument, t: number, tag: string, txt?: string) => MiniNode,
): MiniNode {
  const clone = makeNode(
    node.ownerDocument,
    node.nodeType,
    node.tagName,
    node.nodeType === 3 || node.nodeType === 8 ? node.textContent : '',
  )
  for (const [k, v] of node.attrs.entries()) clone.setAttribute(k, v)
  clone.attrWriteCount = 0
  if (deep) {
    for (const c of node.childNodes) clone.appendChild(cloneMiniNode(c, true, makeNode))
  }
  return clone
}
