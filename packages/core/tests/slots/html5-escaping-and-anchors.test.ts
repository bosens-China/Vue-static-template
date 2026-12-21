import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import { compilePageBrowser, compileSfcBrowser } from '../../src/browser.js'
import * as reactivityRuntime from '../../src/runtime/reactivity.js'
import { serializeAttributes } from '../../src/utils/html.js'
import { createMemoryResolver } from '../helpers.js'

function runJsWithDoc(js: string, doc: unknown): void {
  const stripped = js.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
  const keys = Object.keys(reactivityRuntime)
  const vals = keys.map((k) => (reactivityRuntime as unknown as Record<string, unknown>)[k])
  new Function('document', ...keys, stripped)(doc, ...vals)
}

describe('Task 4: Escaping, v-show + :style, v-bind="obj", RCDATA <textarea>/<title>, and HTML5 anchors', () => {
  it('rejects unsafe HTML attribute names in serializeAttributes and escapes quotes in ref selectors', async () => {
    const attrs = new Map<string, string | boolean>([
      ['data-valid', 'ok'],
      ['', 'empty'],
      ['bad space', '1'],
      ['bad\ttab', '1'],
      ['bad\nnewline', '1'],
      ['bad/slash', '1'],
      ['bad>gt', '1'],
      ['bad"quote', '1'],
      ["bad'quote", '1'],
      ['onload=alert(1)', '1'],
    ])
    expect(serializeAttributes(attrs)).toBe(' data-valid="ok"')

    const sfc = `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
const count = ref(0)
const singleRef = useTemplateRef("user's")
const doubleRef = useTemplateRef('a"b')
function check() {
  count.value++
  return [singleRef.value?.tagName, doubleRef.value?.tagName]
}
</script>
<template>
  <div ref="user's">{{ count }}</div>
  <span ref='a"b'>ok</span>
  <button @click="check">Check</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/QuotedRefs.vue', { format: false })
      const seenSelectors: string[] = []
      const fn = new Function('document', `${res.js}\nreturn check`)
      const checkFn = fn({
        querySelector(sel: string) {
          seenSelectors.push(sel)
          return { tagName: 'DIV', textContent: '', addEventListener() {} }
        },
      }) as () => unknown[]
      expect(seenSelectors).toContain(`[data-ref="user's"]`)
      expect(seenSelectors).toContain(`[data-ref="a\\"b"]`)
      expect(checkFn()).toEqual(['DIV', 'DIV'])
    }
  })

  it('preserves v-show display:none across :style updates and diffs deleted keys + class/style in dynamic v-bind="obj"', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const visible = ref(false)
const color = ref('red')
const bag = ref<Record<string, unknown>>({
  'data-a': '1',
  'data-b': '2',
  class: ['dyn-c'],
  style: { fontWeight: '700' },
})
function changeColor() {
  color.value = 'blue'
}
function showBox() {
  visible.value = true
}
function shrinkBag() {
  bag.value = { 'data-a': 'updated' }
}
</script>
<template>
  <div ref="box" v-show="visible" style="padding: 4px" :style="{ color }">Box</div>
  <section ref="card" class="base-c" style="margin: 2px" v-show="visible" v-bind="bag">Card</section>
  <button ref="bColor" @click="changeColor">Color</button>
  <button ref="bShow" @click="showBox">Show</button>
  <button ref="bBag" @click="shrinkBag">Shrink</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ShowStyleBind.vue', { format: false })

      const makeEl = () => {
        const map = new Map<string, string>()
        const styleObj = { display: '' }
        return {
          attrs: map,
          style: styleObj,
          listeners: new Map<string, () => void>(),
          setAttribute(k: string, v: string) {
            map.set(k, v)
            if (k === 'style') {
              // Simulate real browser: overwriting `style` attribute wipes inline `style.display` unless re-applied!
              styleObj.display = /\bdisplay:\s*none\b/.test(v) ? 'none' : ''
            }
          },
          removeAttribute(k: string) {
            map.delete(k)
            if (k === 'style') styleObj.display = ''
          },
          addEventListener(e: string, cb: () => void) {
            this.listeners.set(e, cb)
          },
        }
      }

      const box = makeEl()
      const card = makeEl()
      const bColor = makeEl()
      const bShow = makeEl()
      const bBag = makeEl()
      const map: Record<string, ReturnType<typeof makeEl>> = {
        '[data-ref="box"]': box,
        '[data-ref="card"]': card,
        '[data-ref="bColor"]': bColor,
        '[data-ref="bShow"]': bShow,
        '[data-ref="bBag"]': bBag,
      }
      runJsWithDoc(res.js, { querySelector: (s: string) => map[s] ?? null })

      // Initial setup: showBindings runs AFTER attrBindings, keeping display: 'none'
      expect(box.style.display).toBe('none')
      expect(card.style.display).toBe('none')
      expect(card.attrs.get('class')).toBe('base-c dyn-c')
      expect(card.attrs.get('style')).toBe('margin: 2px; font-weight: 700')
      expect(card.attrs.get('data-a')).toBe('1')
      expect(card.attrs.get('data-b')).toBe('2')

      // Updating :style while hidden MUST preserve v-show display: 'none'!
      bColor.listeners.get('click')!()
      expect(box.attrs.get('style')).toBe('padding: 4px; color: blue')
      expect(box.style.display).toBe('none')

      // Deleting keys ('data-b', 'class', 'style') from v-bind="bag" removes 'data-b' and restores static class/style while preserving v-show!
      bBag.listeners.get('click')!()
      expect(card.attrs.get('data-a')).toBe('updated')
      expect(card.attrs.has('data-b')).toBe(false)
      expect(card.attrs.get('class')).toBe('base-c')
      expect(card.attrs.get('style')).toBe('margin: 2px')
      expect(card.style.display).toBe('none')

      // Showing via v-show clears display: 'none' without losing :style!
      bShow.listeners.get('click')!()
      expect(box.style.display).toBe('')
      expect(card.style.display).toBe('')
    }
  })

  it('evaluates static attrs + v-bind in declaration order with false/null/undefined deletion and handles RCDATA <textarea>/<title> + leading newline', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Badge.vue': `<template><span title="inner" data-keep="1" disabled><slot /></span></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Badge from '../components/Badge.vue'
const user = ref('Alice')
const leadingCode = '\\nconst x = 1'
</script>
<template>
  <title>Site - {{ user }}</title>
  <button disabled :disabled="false" data-a="1" :data-a="null" data-b="2" :data-b="undefined" v-bind="{ title: 'from-obj' }" title="from-attr">Btn</button>
  <Badge :disabled="false" title="before" v-bind="{ title: 'after', 'data-keep': null }">Hi</Badge>
  <textarea>Hello {{ user }}!</textarea>
  <textarea>{{ leadingCode }}</textarea>
  <pre>{{ leadingCode }}</pre>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      expect(res.html).toContain('<button title="from-attr">Btn</button>')
      expect(res.html).toContain('<span title="after">Hi</span>')
      // RCDATA <title> and <textarea> must NEVER contain <span data-bind>
      expect(res.html).not.toContain('<span data-bind')
      expect(res.html).toMatch(/<title data-ref="[^"]+">Site - Alice<\/title>/)
      expect(res.html).toMatch(/<textarea data-ref="[^"]+">Hello Alice!<\/textarea>/)
      // Leading newline on <textarea> and <pre> emits double \n so HTML5 parser preserves leading \n
      expect(res.html).toContain('<textarea>\n\nconst x = 1</textarea>')
      expect(res.html).toContain('<pre>\n\nconst x = 1</pre>')
    }
  })

  it('emits valid HTML5 <template> anchors in restricted parents, phrasing <span style="display: contents"> in <p>, and unwraps static multi-root data-c', async () => {
    const resolver = createMemoryResolver({
      '/src/components/MultiStatic.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { label = 'x' } = defineProps<{ label?: string }>()
const prunedOnly = ref('dead')
const showDead = false
</script>
<template><span v-if="showDead">{{ prunedOnly }}:{{ label }}</span><em>StaticA</em><strong>!</strong></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import MultiStatic from '../components/MultiStatic.vue'
const showOpt = ref(true)
const extraRows = ref(['R1', 'R2'])
const vip = ref(true)
function update() {
  showOpt.value = false
  extraRows.value = ['R3']
}
</script>
<template>
  <select>
    <option value="">Pick</option>
    <option v-if="showOpt" value="special">Special</option>
    <option value="end">End</option>
  </select>
  <table>
    <tbody>
      <tr class="fixed"><td>Fixed</td></tr>
      <tr v-for="r in extraRows"><td>{{ r }}</td></tr>
      <tr class="tail"><td>Tail</td></tr>
    </tbody>
  </table>
  <p>Greeting: <template v-if="vip"><b>VIP</b> user</template><MultiStatic :label="extraRows[0]" /></p>
  <button ref="btn" @click="update">Update</button>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      // 1. Zero invalid <div>/<span> inside <select> or <tbody>
      expect(res.html).not.toMatch(/<select>[\s\S]*?<(?:div|span)\b[\s\S]*?<\/select>/)
      expect(res.html).not.toMatch(/<tbody>[\s\S]*?<(?:div|span)\b[\s\S]*?<\/tbody>/)
      expect(res.html).toContain(
        '<template data-if="index-if-1" data-vn="1"></template><option value="special">Special</option>',
      )
      expect(res.html).toContain(
        '<template data-list="index-list-1" data-vn="2"></template><tr><td>R1</td></tr><tr><td>R2</td></tr>',
      )

      // 2. <template v-if> inside <p> uses <span style="display: contents">, not <div>
      expect(res.html).toContain(
        '<span data-if="index-if-2" style="display: contents"><b>VIP</b> user</span>',
      )

      // 3. MultiStatic (0 B static multi-root child with dynamic prop) has NO leftover <div style="display: contents"> wrapper!
      expect(res.html).not.toContain('<div style="display: contents">')
      expect(res.html).toContain('<em>StaticA</em><strong>!</strong></p>')

      // 4. Runtime __replaceAnchor replaces ONLY managed siblings right after <template>, preserving Fixed and Tail siblings!
      const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
      interface SibNode {
        tagName: string
        nodeType: number
        textContent: string
        attrs: Map<string, string>
        children: SibNode[]
        childNodes: SibNode[]
        parentNode: SibNode | null
        nextSibling: SibNode | null
        getAttribute(k: string): string | null
        setAttribute(k: string, v: string): void
        removeChild(c: SibNode): void
        insertBefore(node: SibNode, ref: SibNode | null): void
        appendChild(c: SibNode): SibNode
      }
      const syncSiblings = (p: SibNode) => {
        for (let i = 0; i < p.children.length; i++) {
          p.children[i]!.parentNode = p
          p.children[i]!.nextSibling = p.children[i + 1] ?? null
        }
        p.childNodes = p.children
        p.textContent = p.children.map((c) => c.textContent).join('')
      }
      const mkNode = (tag: string, text = ''): SibNode => {
        const n: SibNode = {
          tagName: tag.toUpperCase(),
          nodeType: tag === '#TEXT' ? 3 : 1,
          textContent: text,
          attrs: new Map(),
          children: [],
          childNodes: [],
          parentNode: null,
          nextSibling: null,
          getAttribute(k) {
            return this.attrs.get(k) ?? null
          },
          setAttribute(k, v) {
            this.attrs.set(k, v)
          },
          removeChild(c) {
            const idx = this.children.indexOf(c)
            if (idx !== -1) this.children.splice(idx, 1)
            c.parentNode = null
            syncSiblings(this)
          },
          insertBefore(fragOrNode, refNode) {
            const incoming =
              fragOrNode.tagName === '#FRAG' ? [...fragOrNode.children] : [fragOrNode]
            if (fragOrNode.tagName === '#FRAG') fragOrNode.children = []
            const idx = refNode ? this.children.indexOf(refNode) : this.children.length
            this.children.splice(idx === -1 ? this.children.length : idx, 0, ...incoming)
            syncSiblings(this)
          },
          appendChild(c) {
            this.children.push(c)
            syncSiblings(this)
            return c
          },
        }
        return n
      }

      const tbody = mkNode('tbody')
      const fixedRow = mkNode('tr', 'Fixed')
      const tplList = mkNode('template')
      tplList.setAttribute('data-vn', '2')
      const preR1 = mkNode('tr', 'R1')
      const preR2 = mkNode('tr', 'R2')
      const tailRow = mkNode('tr', 'Tail')
      tbody.children.push(fixedRow, tplList, preR1, preR2, tailRow)
      syncSiblings(tbody)

      let clickFn: (() => void) | null = null
      const btn = {
        addEventListener(_e: string, cb: () => void) {
          clickFn = cb
        },
      }
      runJsWithDoc(js, {
        querySelector: (s: string) =>
          s === '[data-list="index-list-1"]' ? tplList : s === '[data-ref="btn"]' ? btn : null,
        createDocumentFragment: () => mkNode('#FRAG'),
        createElement: (t: string) => mkNode(t),
        createTextNode: (txt: string) => mkNode('#TEXT', txt),
      })

      clickFn!()
      expect(tbody.children.map((c) => `${c.tagName}:${c.textContent}`)).toEqual([
        'TR:Fixed',
        'TEMPLATE:',
        'TR:R3',
        'TR:Tail',
      ])
    }
  })
})
