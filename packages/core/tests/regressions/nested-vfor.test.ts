import { describe, expect, it } from 'vitest'
import { compileSfc } from '../../src/index.js'
import * as reactivityRuntime from '../../src/runtime/reactivity.js'

interface MockNode {
  kind: 'text' | 'element' | 'fragment'
  tag?: string
  text?: string
  attrs: Map<string, string>
  children: MockNode[]
  listeners: Map<string, Array<() => void>>
  className: string
  style: Record<string, string>
  appendChild(child: MockNode): MockNode
  replaceChildren(child: MockNode): void
  setAttribute(name: string, value: string): void
  toggleAttribute(name: string, force?: boolean): void
  addEventListener(event: string, fn: () => void): void
  click(): void
  toHtml(): string
}

function createMockNode(kind: MockNode['kind'], tagOrText = ''): MockNode {
  const node: MockNode = {
    kind,
    tag: kind === 'element' ? tagOrText : undefined,
    text: kind === 'text' ? tagOrText : undefined,
    attrs: new Map(),
    children: [],
    listeners: new Map(),
    className: '',
    style: {},
    appendChild(child) {
      if (child.kind === 'fragment') {
        this.children.push(...child.children)
        child.children.length = 0
      } else {
        this.children.push(child)
      }
      return child
    },
    replaceChildren(child) {
      this.children.length = 0
      this.appendChild(child)
    },
    setAttribute(name, value) {
      if (name === 'class') this.className = value
      this.attrs.set(name, value)
    },
    toggleAttribute(name, force) {
      if (force) this.attrs.set(name, '')
      else this.attrs.delete(name)
    },
    addEventListener(event, fn) {
      const list = this.listeners.get(event) ?? []
      list.push(fn)
      this.listeners.set(event, list)
    },
    click() {
      for (const fn of this.listeners.get('click') ?? []) fn()
    },
    toHtml() {
      if (this.kind === 'text') return this.text ?? ''
      if (this.kind === 'fragment') return this.children.map((c) => c.toHtml()).join('')
      const inner = this.children.map((c) => c.toHtml()).join('')
      return `<${this.tag}>${inner}</${this.tag}>`
    },
  }
  return node
}

function compactHtml(html: string): string {
  return html.replace(/>\s+</g, '><').trim()
}

function runGeneratedJs(js: string, selectors: string[]): Map<string, MockNode> {
  const elements = new Map<string, MockNode>()
  for (const sel of selectors) {
    elements.set(sel, createMockNode('element', 'div'))
  }
  const mockDocument = {
    querySelector(sel: string) {
      return elements.get(sel) ?? null
    },
    createDocumentFragment() {
      return createMockNode('fragment')
    },
    createElement(tag: string) {
      return createMockNode('element', tag)
    },
    createElementNS(_ns: string, tag: string) {
      return createMockNode('element', tag)
    },
    createTextNode(text: string) {
      return createMockNode('text', text)
    },
  }
  const stripped = js.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
  const keys = Object.keys(reactivityRuntime)
  const vals = keys.map((k) => (reactivityRuntime as unknown as Record<string, unknown>)[k])
  const runner = new Function('document', ...keys, stripped) as (
    doc: typeof mockDocument,
    ...args: unknown[]
  ) => void
  runner(mockDocument, ...vals)
  return elements
}

describe('nested v-for inside dynamic v-for and dynamic v-if (V04-01)', () => {
  it('renders and updates outer dynamic v-for with inner static v-for (table pagination)', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const columns = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role' },
]
const allRows = [
  { name: 'Alice', role: 'Admin' },
  { name: 'Bob', role: 'User' },
  { name: 'Carol', role: 'Editor' },
]
const page = ref(0)
const pageSize = 2
const visibleRows = computed(() =>
  allRows.slice(page.value * pageSize, (page.value + 1) * pageSize),
)
function nextPage() {
  page.value++
}
</script>
<template>
  <table>
    <tbody>
      <tr v-for="row in visibleRows">
        <td v-for="col in columns">{{ row[col.key] }}</td>
      </tr>
    </tbody>
  </table>
  <button @click="nextPage">Next</button>
</template>`,
      '/src/TablePage.vue',
    )

    const html = compactHtml(res.html)
    expect(html).toContain('<tr><td>Alice</td><td>Admin</td></tr>')
    expect(html).toContain('<tr><td>Bob</td><td>User</td></tr>')
    expect(html).not.toContain('Carol')

    expect(res.js).toContain('for (const [row] of __entries)')
    expect(res.js).toMatch(/for \(const \[col\] of __entries\d+\)/)
    expect(res.js).toContain('row[col.key]')

    const nodes = runGeneratedJs(res.js, [
      '[data-list="table-page-list-1"]',
      '[data-ref="table-page-button-1"]',
    ])
    nodes.get('[data-ref="table-page-button-1"]')!.click()
    expect(nodes.get('[data-list="table-page-list-1"]')!.toHtml()).toBe(
      '<div><tr><td>Carol</td><td>Editor</td></tr></div>',
    )
  })

  it('supports multi-level nested v-for over outer item properties without variable collisions', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const rows = ref([
  {
    id: 'r1',
    cells: [
      { title: 'A', tags: ['x', 'y'] },
      { title: 'B', tags: ['z'] },
    ],
  },
])
function swapRows() {
  rows.value = [{ id: 'r2', cells: [{ title: 'C', tags: ['m', 'n'] }] }]
}
</script>
<template>
  <section>
    <article v-for="row in rows">
      <div v-for="cell in row.cells">
        <span>{{ row.id }}-{{ cell.title }}</span>
        <em v-for="tag in cell.tags">{{ tag }}</em>
      </div>
    </article>
  </section>
  <button @click="swapRows">Swap</button>
</template>`,
      '/src/MatrixPage.vue',
    )

    const html = compactHtml(res.html)
    expect(html).toContain('<span>r1-A</span><em>x</em><em>y</em>')
    expect(html).toContain('<span>r1-B</span><em>z</em>')

    const nodes = runGeneratedJs(res.js, [
      '[data-list="matrix-page-list-1"]',
      '[data-ref="matrix-page-button-1"]',
    ])
    nodes.get('[data-ref="matrix-page-button-1"]')!.click()
    expect(nodes.get('[data-list="matrix-page-list-1"]')!.toHtml()).toBe(
      '<div><article><div><span>r2-C</span><em>m</em><em>n</em></div></article></div>',
    )
  })

  it('tracks reactive dependencies of nested v-for sources in both zero-runtime and signal-runtime modes', async () => {
    const zeroRuntime = await compileSfc(
      `<script setup lang="ts">
const rows = ref([{ name: 'Alice', role: 'Admin', city: 'NYC' }])
const showCity = ref(false)
const activeCols = computed(() =>
  showCity.value ? ['name', 'role', 'city'] : ['name', 'role'],
)
function toggleCity() {
  showCity.value = !showCity.value
}
</script>
<template>
  <table>
    <tbody>
      <tr v-for="row in rows">
        <td v-for="col of activeCols">{{ row[col] }}</td>
      </tr>
    </tbody>
  </table>
  <button @click="toggleCity">Toggle</button>
</template>`,
      '/src/ReactiveCols.vue',
    )

    const html = compactHtml(zeroRuntime.html)
    expect(html).toContain('<tr><td>Alice</td><td>Admin</td></tr>')
    expect(html).not.toContain('NYC')
    expect(zeroRuntime.js).toContain('renderList1(__init1)')

    const nodes = runGeneratedJs(zeroRuntime.js, [
      '[data-list="reactive-cols-list-1"]',
      '[data-ref="reactive-cols-button-1"]',
    ])
    nodes.get('[data-ref="reactive-cols-button-1"]')!.click()
    expect(nodes.get('[data-list="reactive-cols-list-1"]')!.toHtml()).toBe(
      '<div><tr><td>Alice</td><td>Admin</td><td>NYC</td></tr></div>',
    )

    const signalRuntime = await compileSfc(
      `<script setup lang="ts">
import { ref, computed, watch } from 'vite-plugin-vue-static'
const rows = ref([{ name: 'Alice', role: 'Admin' }])
const cols = ref(['name'])
const colCount = computed(() => cols.value.length)
watch(colCount, () => {})
</script>
<template>
  <table>
    <tbody>
      <tr v-for="row in rows">
        <td v-for="col in cols">{{ row[col] }}</td>
      </tr>
    </tbody>
  </table>
</template>`,
      '/src/SignalNested.vue',
    )

    expect(signalRuntime.js).toContain('unref(cols)')
    expect(signalRuntime.js).toMatch(/for \(const \[col\] of __entries\d+\)/)
    expect(signalRuntime.js).toContain('effect(() => {')
  })

  it('handles v-for inside dynamic v-if, combined v-if + v-for, and nested <template v-for>', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const show = ref(true)
const items = ref(['one', 'two'])
const columns = [
  { key: 'a', label: 'A' },
  { key: 'b', label: 'B' },
]
const rows = ref([{ a: '1', b: '2' }])
function updateAll() {
  show.value = true
  items.value = ['three']
  rows.value = [{ a: '9', b: '8' }]
}
</script>
<template>
  <section v-if="show">
    <span v-for="item in items">{{ item }}</span>
  </section>
  <ul>
    <li v-if="show" v-for="item in items">{{ item }}</li>
  </ul>
  <table>
    <tbody>
      <tr v-for="row in rows">
        <template v-for="(col, cIdx) in columns">
          <th>{{ cIdx }}:{{ col.label }}</th>
          <td>{{ row[col.key] }}</td>
        </template>
      </tr>
    </tbody>
  </table>
  <button @click="updateAll">Update</button>
</template>`,
      '/src/IfAndTemplateFor.vue',
    )

    const html = compactHtml(res.html)
    expect(html).toContain('<section><span>one</span><span>two</span></section>')
    expect(html).toContain('<li>one</li><li>two</li>')
    expect(html).toContain('<tr><th>0:A</th><td>1</td><th>1:B</th><td>2</td></tr>')
    expect(res.js).toContain('renderIf1(__init1)')
    expect(res.js).toContain('renderIf2(__init2)')

    const nodes = runGeneratedJs(res.js, [
      '[data-if="if-and-template-for-if-1"]',
      '[data-if="if-and-template-for-if-2"]',
      '[data-list="if-and-template-for-list-1"]',
      '[data-ref="if-and-template-for-button-1"]',
    ])
    nodes.get('[data-ref="if-and-template-for-button-1"]')!.click()
    expect(nodes.get('[data-if="if-and-template-for-if-1"]')!.toHtml()).toBe(
      '<div><section><span>three</span></section></div>',
    )
    expect(nodes.get('[data-if="if-and-template-for-if-2"]')!.toHtml()).toBe(
      '<div><li>three</li></div>',
    )
    expect(nodes.get('[data-list="if-and-template-for-list-1"]')!.toHtml()).toBe(
      '<div><tr><th>0:A</th><td>9</td><th>1:B</th><td>8</td></tr></div>',
    )
  })

  it('handles destructured loop patterns and inner index variables without shadowing bugs', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const label = ref('OUTER_REF')
const rows = ref([
  { id: 'r1', items: [{ label: 'first', val: 10 }] },
])
function next() {
  rows.value = [
    {
      id: 'r2',
      items: [
        { label: 'alpha', val: 1 },
        { label: 'beta', val: 2 },
      ],
    },
  ]
}
</script>
<template>
  <div>
    <p>{{ label }}</p>
    <section v-for="({ id, items }, i) in rows">
      <span v-for="({ label, val }, i) in items">{{ id }}:{{ i }}:{{ label }}={{ val }}</span>
    </section>
  </div>
  <button @click="next">Next</button>
</template>`,
      '/src/DestructureScope.vue',
    )

    expect(compactHtml(res.html)).toContain('<span>r1:0:first=10</span>')
    expect(res.js).toContain('for (const [{ id, items }, i] of __entries)')
    expect(res.js).toMatch(/for \(const \[\{ label, val \}, i\] of __entries\d+\)/)
    expect(res.js).not.toMatch(/function updateLabel\(\) \{[^}]*renderList1\(\)/)

    const nodes = runGeneratedJs(res.js, [
      '[data-ref="destructure-scope-p-1"]',
      '[data-list="destructure-scope-list-1"]',
      '[data-ref="destructure-scope-button-1"]',
    ])
    nodes.get('[data-ref="destructure-scope-button-1"]')!.click()
    expect(nodes.get('[data-list="destructure-scope-list-1"]')!.toHtml()).toBe(
      '<div><section><span>r2:0:alpha=1</span><span>r2:1:beta=2</span></section></div>',
    )
  })
})
