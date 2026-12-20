import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import { compilePageBrowser, compileSfcBrowser } from '../../src/browser.js'
import * as reactivityRuntime from '../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../helpers.js'

interface MockDomEl {
  tagName: string
  attrs: Map<string, string>
  children: MockDomEl[]
  parentNode: MockDomEl | null
  textContent: string
  value: string
  checked: boolean
  multiple: boolean
  style: { display: string }
  listeners: Map<string, Array<(ev?: unknown) => void>>
  options?: MockDomEl[]
  selectedOptions?: MockDomEl[]
  selected?: boolean
  setAttribute(k: string, v: string): void
  getAttribute(k: string): string | null
  removeAttribute(k: string): void
  toggleAttribute(k: string, force?: boolean): void
  addEventListener(evt: string, fn: (ev?: unknown) => void): void
  dispatch(evt: string, payload?: unknown): void
  appendChild(child: MockDomEl): MockDomEl
  replaceChildren(frag: MockDomEl): void
}

function createMockElement(tag: string, isSvg = false): MockDomEl {
  const el: MockDomEl = {
    tagName: tag.toUpperCase(),
    attrs: new Map(),
    children: [],
    parentNode: null,
    textContent: '',
    value: '',
    checked: false,
    multiple: false,
    style: { display: '' },
    listeners: new Map(),
    setAttribute(k, v) {
      this.attrs.set(k, String(v))
      if (k === 'value') this.value = String(v)
      if (k === 'multiple') this.multiple = true
    },
    getAttribute(k) {
      return this.attrs.get(k) ?? null
    },
    removeAttribute(k) {
      this.attrs.delete(k)
      if (k === 'multiple') this.multiple = false
    },
    toggleAttribute(k, force) {
      const on = force === undefined ? !this.attrs.has(k) : force
      if (on) this.setAttribute(k, '')
      else this.removeAttribute(k)
    },
    addEventListener(evt, fn) {
      const list = this.listeners.get(evt) ?? []
      list.push(fn)
      this.listeners.set(evt, list)
    },
    dispatch(evt, payload = {}) {
      for (const fn of this.listeners.get(evt) ?? []) fn(payload)
    },
    appendChild(child) {
      child.parentNode = this
      this.children.push(child)
      if (child.tagName === '#TEXT') this.textContent += child.textContent
      return child
    },
    replaceChildren(frag) {
      for (const c of this.children) c.parentNode = null
      this.children = [...frag.children]
      for (const c of this.children) c.parentNode = this
      this.textContent = this.children.map((c) => c.textContent).join('')
    },
  }

  if (isSvg) {
    Object.defineProperty(el, 'className', {
      get() {
        return { baseVal: el.attrs.get('class') ?? '' }
      },
      set() {
        throw new TypeError(
          'Cannot set property className of #<SVGElement> which has only a getter',
        )
      },
    })
  }
  return el
}

function runInMockDom(js: string, bySelector: Record<string, MockDomEl>): void {
  const strippedImports = js.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
  const doc = {
    querySelector(sel: string) {
      return bySelector[sel] ?? null
    },
    createDocumentFragment() {
      return createMockElement('#FRAG')
    },
    createElement(tag: string) {
      return createMockElement(tag, false)
    },
    createElementNS(_ns: string, tag: string) {
      return createMockElement(tag, true)
    },
    createTextNode(text: string) {
      const t = createMockElement('#TEXT')
      t.textContent = text
      return t
    },
  }
  const apiNames = Object.keys(reactivityRuntime)
  const apiValues = apiNames.map(
    (k) => (reactivityRuntime as unknown as Record<string, unknown>)[k],
  )
  const fn = new Function('document', ...apiNames, strippedImports) as (
    d: typeof doc,
    ...args: unknown[]
  ) => void
  fn(doc, ...apiValues)
}

describe('Task 1 & 2: SVG dynamic :class and complete native/dynamic v-model', () => {
  it('updates <svg :class> and <path :class> via setAttribute/removeAttribute without touching read-only SVGElement.className', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const active = ref(true)
const showDynamic = ref(true)
function toggle() {
  active.value = !active.value
}
</script>
<template>
  <svg ref="icon" class="icon-base" :class="{ 'is-active': active }">
    <path ref="shape" :class="active ? 'stroke-on' : ''" d="M0 0" />
  </svg>
  <div v-if="showDynamic">
    <svg :class="active ? 'dyn-svg' : ''">
      <path :class="{ 'dyn-path': active }" d="M1 1" />
    </svg>
  </div>
  <button ref="btn" @click="toggle">Flip</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/SvgClass.vue', { format: false })
      expect(res.js).not.toContain('.className =')

      const icon = createMockElement('svg', true)
      const shape = createMockElement('path', true)
      const dynHost = createMockElement('div', false)
      const btn = createMockElement('button', false)

      runInMockDom(res.js, {
        '[data-ref="icon"]': icon,
        '[data-ref="shape"]': shape,
        '[data-if="svg-class-if-1"]': dynHost,
        '[data-ref="btn"]': btn,
      })

      expect(icon.getAttribute('class')).toBe('icon-base is-active')
      expect(shape.getAttribute('class')).toBe('stroke-on')

      btn.dispatch('click')
      expect(icon.getAttribute('class')).toBe('icon-base')
      expect(shape.getAttribute('class')).toBeNull()
      const dynWrapper = dynHost.children[0]!
      const dynSvg = dynWrapper.children[0]!
      const dynPath = dynSvg.children[0]!
      expect(dynSvg.getAttribute('class')).toBeNull()
      expect(dynPath.getAttribute('class')).toBeNull()

      btn.dispatch('click')
      const nextSvg = dynHost.children[0]!.children[0]!
      const nextPath = nextSvg.children[0]!
      expect(nextSvg.getAttribute('class')).toBe('dyn-svg')
      expect(nextPath.getAttribute('class')).toBe('dyn-path')
    }
  })

  it('pre-renders initial HTML for input/checkbox/radio/textarea/select and supports member/index v-model + modifiers in 0B and Signal modes', async () => {
    const buildSfc = (signalMode: boolean) => `<script setup lang="ts">
import { ref${signalMode ? ', watch' : ''} } from 'vite-plugin-vue-static'
const form = ref({ name: 'Alice', bio: 'Hello world', role: 'editor', level: 2, agreed: true, kind: 'pro' })
const items = ref([{ done: true }, { done: false }])
${signalMode ? 'const seen: string[] = []\nwatch(form, (v) => { seen.push(v.name) })' : ''}
</script>
<template>
  <input ref="nameIn" v-model.trim.lazy="form.name" type="text" />
  <input ref="levelIn" v-model.number="form.level" type="text" />
  <input ref="agreeIn" v-model="form.agreed" type="checkbox" />
  <input ref="radioFree" v-model="form.kind" type="radio" value="free" />
  <input ref="radioPro" v-model="form.kind" type="radio" value="pro" />
  <textarea ref="bioIn" v-model.trim="form.bio"></textarea>
  <select ref="roleSel" v-model="form.role">
    <option value="viewer">Viewer</option>
    <option value="editor">Editor</option>
    <option>admin</option>
  </select>
  <input ref="item0" v-model="items[0].done" type="checkbox" />
  <p ref="summary">{{ \`\${form.name}|\${form.level}|\${typeof form.level}|\${form.agreed}|\${form.kind}|\${form.bio}|\${form.role}|\${items[0].done}\` }}</p>
</template>`

    for (const signalMode of [false, true]) {
      for (const compile of [compileSfc, compileSfcBrowser]) {
        const res = await compile(buildSfc(signalMode), '/src/FormDemo.vue', { format: false })

        // Verify initial static HTML pre-rendering of value, checked, textarea body, and option selected
        expect(res.html).toContain('value="Alice"')
        expect(res.html).toContain('value="2"')
        expect(res.html).toMatch(/data-ref="agreeIn"[^>]*\bchecked\b/)
        expect(res.html).toMatch(/data-ref="radioPro"[^>]*\bchecked\b/)
        expect(res.html).not.toMatch(/data-ref="radioFree"[^>]*\bchecked\b/)
        expect(res.html).toContain('>Hello world</textarea>')
        expect(res.html).toMatch(/<option value="editor" selected>Editor<\/option>/)
        expect(res.html).not.toMatch(/<option value="viewer" selected>/)

        const els: Record<string, MockDomEl> = {
          '[data-ref="nameIn"]': createMockElement('input'),
          '[data-ref="levelIn"]': createMockElement('input'),
          '[data-ref="agreeIn"]': createMockElement('input'),
          '[data-ref="radioFree"]': createMockElement('input'),
          '[data-ref="radioPro"]': createMockElement('input'),
          '[data-ref="bioIn"]': createMockElement('textarea'),
          '[data-ref="roleSel"]': createMockElement('select'),
          '[data-ref="item0"]': createMockElement('input'),
          '[data-ref="summary"]': createMockElement('p'),
        }
        els['[data-ref="radioFree"]']!.value = 'free'
        els['[data-ref="radioPro"]']!.value = 'pro'

        runInMockDom(res.js, els)
        expect(els['[data-ref="summary"]']!.textContent).toBe(
          'Alice|2|number|true|pro|Hello world|editor|true',
        )

        // .lazy listens on 'change', not 'input', and .trim trims whitespace
        els['[data-ref="nameIn"]']!.value = '  Bob  '
        els['[data-ref="nameIn"]']!.dispatch('input')
        expect(els['[data-ref="summary"]']!.textContent).toContain('Alice|')
        els['[data-ref="nameIn"]']!.dispatch('change')
        expect(els['[data-ref="summary"]']!.textContent).toContain('Bob|')

        // .number coerces numeric input
        els['[data-ref="levelIn"]']!.value = '42'
        els['[data-ref="levelIn"]']!.dispatch('input')
        expect(els['[data-ref="summary"]']!.textContent).toContain('|42|number|')

        // checkbox, radio, textarea, select, and indexed items[0].done
        els['[data-ref="agreeIn"]']!.checked = false
        els['[data-ref="agreeIn"]']!.dispatch('change')
        els['[data-ref="radioFree"]']!.checked = true
        els['[data-ref="radioFree"]']!.dispatch('change')
        els['[data-ref="bioIn"]']!.value = '  Updated bio  '
        els['[data-ref="bioIn"]']!.dispatch('input')
        els['[data-ref="roleSel"]']!.value = 'admin'
        els['[data-ref="roleSel"]']!.dispatch('change')
        els['[data-ref="item0"]']!.checked = false
        els['[data-ref="item0"]']!.dispatch('change')

        expect(els['[data-ref="summary"]']!.textContent).toBe(
          'Bob|42|number|false|free|Updated bio|admin|false',
        )
      }
    }
  })

  it('supports native v-model inside dynamic v-if and dynamic v-for without false dead-state pruning', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/index.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
const showEditor = ref(false)
const profile = ref({ title: 'Init', role: 'user' })
const todos = ref([{ label: 'A', done: false }, { label: 'B', done: true }])
const doneCount = computed(() => todos.value.filter((t) => t.done).length)
function openEditor() {
  showEditor.value = true
}
</script>
<template>
  <button ref="openBtn" @click="openEditor">Open</button>
  <div v-if="showEditor">
    <textarea v-model.trim="profile.title"></textarea>
    <select v-model="profile.role">
      <option value="user">User</option>
      <option value="admin">Admin</option>
    </select>
  </div>
  <ul ref="todoList">
    <li v-for="(todo, i) in todos">
      <input type="checkbox" v-model="todos[i].done" />
    </li>
  </ul>
  <output ref="out">{{ [profile.title, profile.role, doneCount].join(':') }}</output>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code

      const openBtn = createMockElement('button')
      const ifHost = createMockElement('div')
      const listHost = createMockElement('ul')
      const out = createMockElement('output')

      runInMockDom(js, {
        '[data-ref="openBtn"]': openBtn,
        '[data-if="index-if-1"]': ifHost,
        '[data-list="index-list-1"]': listHost,
        '[data-ref="out"]': out,
      })

      expect(out.textContent).toBe('Init:user:1')
      openBtn.dispatch('click')
      const wrapper = ifHost.children[0]!
      const textarea = wrapper.children[0]!
      const select = wrapper.children[1]!
      expect(textarea.value).toBe('Init')
      expect(select.value).toBe('user')

      textarea.value = '  Shipped  '
      textarea.dispatch('input')
      select.value = 'admin'
      select.dispatch('change')
      expect(out.textContent).toBe('Shipped:admin:1')
    }
  })

  it('triggers backing refs for loop-alias member v-model on method-call and computed v-for sources in 0 B and Signal modes', async () => {
    for (const useSignal of [false, true]) {
      const sfc = `<script setup lang="ts">
import { computed, ref${useSignal ? ', watch' : ''} } from 'vite-plugin-vue-static'
const todos = ref([{ label: 'A', done: false }, { label: 'B', done: false }])
const visibleTodos = computed(() => todos.value.filter((t) => t.label !== 'skip'))
const doneCount = computed(() => todos.value.filter((t) => t.done).length)
${useSignal ? 'watch(todos, () => {})' : ''}
</script>
<template>
  <ul ref="sliceList">
    <li v-for="todo in todos.slice(0, 2)">
      <input type="checkbox" v-model="todo.done" />
    </li>
  </ul>
  <ul ref="compList">
    <li v-for="todo in visibleTodos">
      <input type="checkbox" v-model="todo.done" />
    </li>
  </ul>
  <output ref="out">{{ doneCount }}</output>
</template>`
      const resolver = createMemoryResolver({ '/src/pages/index.vue': sfc })
      for (const runCompile of [compilePage, compilePageBrowser]) {
        const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
        const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
        const list1 = createMockElement('ul')
        const list2 = createMockElement('ul')
        const out = createMockElement('output')
        runInMockDom(js, {
          '[data-list="index-list-1"]': list1,
          '[data-list="index-list-2"]': list2,
          '[data-ref="out"]': out,
        })
        expect(out.textContent).toBe('0')

        // Toggle via `todos.slice(0, 2)` loop alias
        const cbSlice = list1.children[0]!.children[0]!
        cbSlice.checked = true
        cbSlice.dispatch('change')
        expect(out.textContent).toBe('1')

        // Toggle second item via `visibleTodos` computed loop alias
        const cbComp = list2.children[1]!.children[0]!
        cbComp.checked = true
        cbComp.dispatch('change')
        expect(out.textContent).toBe('2')
      }
    }
  })
})
