import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import * as reactivity from '../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../helpers.js'

interface MiniElement {
  tagName: string
  textContent: string
  className: string
  style: Record<string, string>
  attrs: Map<string, string>
  children: MiniElement[]
  listeners: Map<string, Array<(e: unknown) => void>>
  dialogOpen: boolean
  showModalCalls: number
  closeCalls: number
  setAttribute(name: string, value: string): void
  getAttribute(name: string): string | null
  removeAttribute(name: string): void
  toggleAttribute(name: string, force?: boolean): boolean
  addEventListener(type: string, fn: (e: unknown) => void): void
  dispatch(type: string, event?: unknown): void
  appendChild(child: MiniElement): MiniElement
  replaceChildren(frag: { children: MiniElement[] }): void
  querySelector(selector: string): MiniElement | null
  showModal(): void
  close(): void
}

function createEl(tag: string, attrs: Array<[string, string]> = []): MiniElement {
  const el: MiniElement = {
    tagName: tag.toUpperCase(),
    textContent: '',
    className: '',
    style: {},
    attrs: new Map(attrs),
    children: [],
    listeners: new Map(),
    dialogOpen: false,
    showModalCalls: 0,
    closeCalls: 0,
    setAttribute(name, value) {
      this.attrs.set(name, value)
      if (name === 'class') this.className = value
    },
    getAttribute(name) {
      return this.attrs.get(name) ?? null
    },
    removeAttribute(name) {
      this.attrs.delete(name)
    },
    toggleAttribute(name, force) {
      if (force) this.attrs.set(name, '')
      else this.attrs.delete(name)
      return Boolean(force)
    },
    addEventListener(type, fn) {
      const list = this.listeners.get(type) ?? []
      list.push(fn)
      this.listeners.set(type, list)
    },
    dispatch(type, event = {}) {
      for (const fn of this.listeners.get(type) ?? []) fn(event)
    },
    appendChild(child) {
      this.children.push(child)
      if (child.tagName === '#TEXT') this.textContent += child.textContent
      return child
    },
    replaceChildren(frag) {
      this.children = [...frag.children]
      this.textContent = this.children.map((c) => c.textContent).join('')
    },
    querySelector(selector) {
      const m = /^\[([a-z-]+)="([^"]+)"\]$/.exec(selector)
      if (!m) return null
      const [, attr, val] = m
      const walk = (nodes: MiniElement[]): MiniElement | null => {
        for (const n of nodes) {
          if (n.attrs.get(attr!) === val) return n
          const hit = walk(n.children)
          if (hit) return hit
        }
        return null
      }
      return walk(this.children)
    },
    showModal() {
      this.dialogOpen = true
      this.showModalCalls++
    },
    close() {
      this.dialogOpen = false
      this.closeCalls++
    },
  }
  return el
}

function parseSimpleHtml(html: string): MiniElement {
  const root = createEl('body')
  const stack: MiniElement[] = [root]
  const tokenRe = /<\/([a-zA-Z0-9-]+)>|<([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g
  let m: RegExpExecArray | null
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[1]) {
      if (stack.length > 1) stack.pop()
    } else if (m[2]) {
      const tag = m[2]
      const rawAttrs = m[3] ?? ''
      const selfClosing = rawAttrs.trim().endsWith('/') || /^(input|br|hr|img|meta|link)$/.test(tag)
      const attrs: Array<[string, string]> = []
      const attrRe = /([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g
      let am: RegExpExecArray | null
      while ((am = attrRe.exec(rawAttrs)) !== null) {
        attrs.push([am[1]!, am[2] ?? ''])
      }
      const el = createEl(tag, attrs)
      stack[stack.length - 1]!.appendChild(el)
      if (!selfClosing) stack.push(el)
    } else if (m[4]) {
      stack[stack.length - 1]!.textContent += m[4]
    }
  }
  return root
}

function createMockDocument(html: string) {
  const body = parseSimpleHtml(html)
  return {
    body,
    querySelector: (sel: string) => body.querySelector(sel),
    createDocumentFragment: () => ({
      children: [] as MiniElement[],
      appendChild(c: MiniElement) {
        this.children.push(c)
        return c
      },
    }),
    createElement: (tag: string) => createEl(tag),
    createTextNode: (text: string) => {
      const t = createEl('#text')
      t.textContent = text
      return t
    },
  }
}

function executeCompiledBundle(
  res: Awaited<ReturnType<typeof compilePage>>,
  extraGlobals: Record<string, unknown> = {},
) {
  const doc = createMockDocument(res.html)
  const exportsByPath = new Map<string, Record<string, unknown>>()
  const componentScripts = res.scripts.filter((s) => s.fileName.startsWith('assets/js/components/'))
  const pageScript = res.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))

  const evalModule = (fileName: string, code: string): Record<string, unknown> => {
    const importedFns: Record<string, unknown> = {}
    const stripped = code
      .replace(
        /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
        (_full, specList: string, spec: string) => {
          const isReactivity = spec.includes('@vue-static-template/core/reactivity')
          const mod = isReactivity
            ? (reactivity as unknown as Record<string, unknown>)
            : (exportsByPath.get(spec.replace(/^\.\.\/components\/|^\.\//, '')) ?? {})
          for (const part of specList.split(',')) {
            const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
            const name = rawName!.trim()
            const alias = (rawAlias ?? name).trim()
            importedFns[alias] = mod[name]
          }
          return ''
        },
      )
      .replace(/export\s+function\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1 = function $1')

    const __exports: Record<string, unknown> = {}
    const argNames = [
      'document',
      '__exports',
      ...Object.keys(importedFns),
      ...Object.keys(extraGlobals),
    ]
    const argVals = [doc, __exports, ...Object.values(importedFns), ...Object.values(extraGlobals)]
    const fn = new Function(...argNames, stripped) as (...args: unknown[]) => void
    fn(...argVals)
    const baseKey = fileName.replace(/^assets\/js\/components\//, '')
    exportsByPath.set(baseKey, __exports)
    return __exports
  }

  // Evaluate components in dependency order (leaf components first)
  const pending = [...componentScripts]
  for (let pass = 0; pass < componentScripts.length + 1 && pending.length > 0; pass++) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const s = pending[i]!
      const deps = [...s.code.matchAll(/from\s+['"]\.\/([^'"]+\.js)['"]/g)].map((m) => m[1]!)
      if (deps.every((d) => exportsByPath.has(d))) {
        evalModule(s.fileName, s.code)
        pending.splice(i, 1)
      }
    }
  }
  if (pageScript) evalModule(pageScript.fileName, pageScript.code)
  return { doc }
}

describe('Parent -> Child reactive props runtime execution', () => {
  it('syncs v-model:open + async ref mutation + watch(() => open) + dialog @close between Erased Parent and Signal Child', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuDialog.vue': `<script setup lang="ts">
import { useTemplateRef, watch } from 'vite-plugin-vue-static'
const { open = false } = defineProps<{ open?: boolean }>()
const emit = defineEmits<{ 'update:open': [v: boolean] }>()
const dialogEl = useTemplateRef<HTMLDialogElement>('dialog')
watch(() => open, (val, oldVal) => {
  ;(globalThis as unknown as { __log: Array<[boolean, boolean | undefined]> }).__log.push([val, oldVal])
  if (val) dialogEl.value?.showModal()
  else dialogEl.value?.close()
})
function onClose() {
  emit('update:open', false)
}
</script>
<template>
  <dialog ref="dialog" @close="onClose"><span data-ref="state">{{ open }}</span></dialog>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuDialog from '../components/LuDialog.vue'
const open = ref(false)
async function saveAndOpen() {
  await Promise.resolve()
  open.value = true
}
function forceClose() {
  open.value = false
}
</script>
<template>
  <main>
    <button ref="openBtn" type="button" @click="saveAndOpen">Open</button>
    <button ref="closeBtn" type="button" @click="forceClose">Close</button>
    <span ref="parentOut">{{ open }}</span>
    <LuDialog v-model:open="open" />
  </main>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const log: Array<[boolean, boolean | undefined]> = []
    ;(globalThis as unknown as { __log?: Array<[boolean, boolean | undefined]> }).__log = log

    const { doc } = executeCompiledBundle(res)
    const openBtn = doc.querySelector('[data-ref="openBtn"]')!
    const closeBtn = doc.querySelector('[data-ref="closeBtn"]')!
    const parentOut = doc.querySelector('[data-ref="parentOut"]')!
    const dialog = doc.querySelector('[data-c="lu-dialog-1"]')!
    const childOut = doc.querySelector('[data-ref="state"]')!

    expect(log).toEqual([])
    expect(dialog.showModalCalls).toBe(0)

    openBtn.dispatch('click')
    await Promise.resolve()
    await reactivity.nextTick()
    expect(log).toEqual([[true, false]])
    expect(dialog.showModalCalls).toBe(1)
    expect(parentOut.textContent).toBe('true')
    expect(childOut.textContent).toBe('true')

    // Child closes natively -> emits update:open(false) -> syncs back to parent & child
    dialog.dispatch('close')
    expect(parentOut.textContent).toBe('false')
    expect(childOut.textContent).toBe('false')
    await reactivity.nextTick()
    expect(dialog.closeCalls).toBe(1)

    // Re-open and close from parent
    openBtn.dispatch('click')
    await Promise.resolve()
    await reactivity.nextTick()
    expect(dialog.showModalCalls).toBe(2)
    closeBtn.dispatch('click')
    expect(childOut.textContent).toBe('false')
    await reactivity.nextTick()
    expect(dialog.closeCalls).toBe(2)
    delete (globalThis as unknown as { __log?: unknown }).__log
  })

  it('runs Erased Parent -> Erased Child updates for primitives, defaults (undefined vs 0), and in-place array push', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ListCard.vue': `<script setup lang="ts">
const { count = 99, items = [] } = defineProps<{ count?: number | undefined; items?: string[] }>()
</script>
<template>
  <div>
    <span ref="num">{{ count }}</span>
    <ul ref="ul"><li v-for="x in items">{{ x }}</li></ul>
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ListCard from '../components/ListCard.vue'
const count = ref<number | undefined>(1)
const items = ref(['a'])
function setZero() { count.value = 0 }
function setUndef() { count.value = undefined }
function addItem() { items.value.push('b') }
</script>
<template>
  <main>
    <button ref="zeroBtn" @click="setZero">0</button>
    <button ref="undefBtn" @click="setUndef">undef</button>
    <button ref="addBtn" @click="addItem">add</button>
    <ListCard :count="count" :items="items" />
  </main>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const { doc } = executeCompiledBundle(res)
    const num = doc.querySelector('[data-ref="num"]')!
    const ul = doc.querySelector('[data-ref="ul"]')!

    doc.querySelector('[data-ref="zeroBtn"]')!.dispatch('click')
    expect(num.textContent).toBe('0')

    doc.querySelector('[data-ref="undefBtn"]')!.dispatch('click')
    expect(num.textContent).toBe('99')

    doc.querySelector('[data-ref="addBtn"]')!.dispatch('click')
    expect(ul.children.map((li) => li.textContent)).toEqual(['a', 'b'])
  })

  it('syncs 3-level Grandparent -> Middle -> Inner forwarding and Signal Parent -> Erased/Signal children', async () => {
    const resolver = createMemoryResolver({
      '/src/components/InnerBox.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
const { open = false, opt = { value: 'init' } } = defineProps<{
  open?: boolean
  opt?: { value: string }
}>()
watch(() => opt.value, (v) => {
  ;(globalThis as unknown as { __optLog: string[] }).__optLog.push(v)
})
</script>
<template>
  <div ref="panel" v-show="open"><span ref="optOut">{{ opt.value }}</span></div>
</template>`,
      '/src/components/MiddleWrap.vue': `<script setup lang="ts">
import InnerBox from './InnerBox.vue'
const { open = false, opt = { value: 'init' } } = defineProps<{
  open?: boolean
  opt?: { value: string }
}>()
</script>
<template><section><InnerBox :open="open" :opt="opt" /></section></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import MiddleWrap from '../components/MiddleWrap.vue'
const open = ref(false)
const opt = ref({ value: 'v1' })
watch(open, () => {})
function updateAll() {
  open.value = true
  opt.value = { value: 'v2' }
}
</script>
<template>
  <main>
    <button ref="goBtn" @click="updateAll">Go</button>
    <MiddleWrap :open="open" :opt="opt" />
  </main>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const optLog: string[] = []
    ;(globalThis as unknown as { __optLog?: string[] }).__optLog = optLog

    const { doc } = executeCompiledBundle(res)
    const panel = doc.querySelector('[data-ref="panel"]')!
    const optOut = doc.querySelector('[data-ref="optOut"]')!

    expect(optOut.textContent).toBe('v1')
    expect(optLog).toEqual([])

    doc.querySelector('[data-ref="goBtn"]')!.dispatch('click')
    expect(panel.style.display).toBe('')
    expect(optOut.textContent).toBe('v2')
    await reactivity.nextTick()
    expect(optLog).toEqual(['v2'])
    delete (globalThis as unknown as { __optLog?: unknown }).__optLog
  })
})
