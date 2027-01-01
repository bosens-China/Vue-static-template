import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import * as reactivity from 'vite-plugin-vue-static/reactivity'
import { describe, expect, it } from 'vitest'
import { clampRangeValue, computeRangePercent } from '../dist/utils/range.js'

const pkgRoot = fileURLToPath(new URL('..', import.meta.url))
const compileFixture = (source: string) =>
  compileSource(source, {
    rootDir: pkgRoot,
    filePath: resolve(pkgRoot, 'src/__form_models_test__.vue'),
    template: false,
  })

type Listener = (event: { type: string; target: FakeElement | null; bubbles: boolean }) => void
type InitHandle = { update?: (next: Record<string, unknown>) => void }
type InitFn = (root: FakeElement, props: Record<string, unknown>) => InitHandle

const sliceBetween = (html: string, cls: string, end: string) =>
  html.split(`class="${cls}"`)[1]!.split(end)[0]!

class FakeElement {
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: FakeElement[] = []
  value = ''
  checked = false
  textContent = ''
  focused = false
  form: FakeElement | null
  private listeners = new Map<string, Listener[]>()
  constructor(attrs: Record<string, string> = {}, form: FakeElement | null = null) {
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v)
    if (attrs.value !== undefined) this.value = attrs.value
    if (attrs.checked !== undefined) this.checked = true
    this.form = form
  }
  append = (...nodes: FakeElement[]) => (this.children.push(...nodes), this)
  getAttribute = (name: string) => this.attrs.get(name) ?? null
  removeAttribute = (name: string) => void this.attrs.delete(name)
  focus = () => void (this.focused = true)
  setAttribute(name: string, val: string) {
    this.attrs.set(name, val)
    if (name === 'style') this.style.cssText = val
  }
  toggleAttribute(name: string, force?: boolean) {
    const next = force ?? !this.attrs.has(name)
    return next ? (this.attrs.set(name, ''), true) : (this.attrs.delete(name), false)
  }
  addEventListener = (type: string, fn: Listener) =>
    void this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn])
  removeEventListener = (type: string, fn: Listener) =>
    void this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((f) => f !== fn),
    )
  dispatchEvent(event: Event) {
    const evt = { type: event.type, target: this, bubbles: Boolean(event.bubbles) }
    for (const fn of [...(this.listeners.get(evt.type) ?? [])]) fn(evt)
    return true
  }
  querySelector(selector: string): FakeElement | null {
    const m = selector.match(/^\[([^=\]]+)="([^"]+)"\]$/)
    if (!m) return null
    for (const child of this.children) {
      if (child.getAttribute(m[1]!) === m[2]) return child
      const hit = child.querySelector(selector)
      if (hit) return hit
    }
    return null
  }
}

function loadInitFn(code: string, extra: Record<string, unknown> = {}): InitFn {
  const runtimeMap: Record<string, unknown> = {
    ...(reactivity as unknown as Record<string, unknown>),
    batch: (fn: () => void) => fn(),
    ...extra,
  }
  const imported: Record<string, unknown> = { ...extra }
  const stripped = code
    .replace(/^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm, (_m, specs, spec) => {
      if (String(spec).includes('reactivity')) {
        for (const part of String(specs).split(',')) {
          const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
          imported[(rawAlias ?? rawName!).trim()] = runtimeMap[rawName!.trim()]
        }
      }
      return ''
    })
    .replace(/export\s+function\s+(init\w+)/, 'function $1')
  const fnName = stripped.match(/function\s+(init\w+)/)![1]!
  const keys = Object.keys(imported)
  const factory = new Function(...keys, `${stripped}\nreturn ${fnName}`) as (
    ...args: unknown[]
  ) => InitFn
  return factory(...keys.map((k) => imported[k]))
}

const findRef = (html: string, tag: string) =>
  html.match(new RegExp(`<${tag}[^>]*\\bdata-ref="([^"]+)"`, 'i'))![1]!

function mountControlled(initFn: InitFn, root: FakeElement, props: Record<string, unknown>) {
  const emittedModel: unknown[] = []
  let handle: InitHandle = {}
  handle = initFn(root, {
    ...props,
    onUpdateModelValue: (v: unknown) => {
      emittedModel.push(v)
      handle.update?.({ modelValue: v })
    },
  })
  return { handle, emittedModel }
}

describe('LuLu form controls defineModel() migration', () => {
  it('LuInput: SSR + controlled/uncontrolled + clear + type="number" + reset', async () => {
    const res = await compileFixture(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
const keyword = ref('hello')
const count = ref('42')
</script>
<template>
  <LuInput v-model="keyword" :clearable="true" />
  <LuInput value="fallback" :clearable="true" />
  <LuInput v-model="count" type="number" :clearable="true" />
</template>`)

    expect(res.body).toContain('value="hello"')
    expect(res.body).toContain('value="fallback"')
    expect(res.body).toContain('value="42"')
    const script = res.scripts.find((s) => s.fileName.includes('lu-input'))!
    expect(script.code).toContain('useModel(')
    expect(script.code).not.toContain('Number(__raw)')

    const initLuInput = loadInitFn(script.code)
    const block = res.body.split('lu-field')[1]!
    const [inputRef, btnRef] = [findRef(block, 'input'), findRef(block, 'button')]
    const form = new FakeElement()
    const inputEl = new FakeElement({ 'data-ref': inputRef, value: 'hello' }, form)
    const clearBtn = new FakeElement({ 'data-ref': btnRef })
    const [emittedInput, emittedChange]: [unknown[], unknown[]] = [[], []]
    let clearCount = 0
    const base = { value: '', clearable: true, disabled: false, readonly: false }
    const { handle, emittedModel } = mountControlled(
      initLuInput,
      new FakeElement().append(inputEl, clearBtn),
      {
        ...base,
        modelValue: 'hello',
        onInput: (v: unknown) => emittedInput.push(v),
        onChange: (v: unknown) => emittedChange.push(v),
        onClear: () => clearCount++,
      },
    )

    inputEl.value = 'world'
    inputEl.dispatchEvent(new Event('input'))
    expect([emittedModel, emittedInput]).toEqual([['world'], ['world']])

    handle.update?.({ modelValue: 'external' })
    await Promise.resolve()
    expect(inputEl.value).toBe('external')

    clearBtn.dispatchEvent(new Event('click'))
    expect([inputEl.value, inputEl.focused, clearCount]).toEqual(['', true, 1])
    expect([emittedModel, emittedInput, emittedChange]).toEqual([
      ['world', ''],
      ['world', ''],
      [''],
    ])

    form.dispatchEvent(new Event('reset'))
    expect([inputEl.value, emittedModel]).toEqual(['hello', ['world', '', 'hello']])

    const freeInput = new FakeElement({ 'data-ref': inputRef, value: 'fallback' })
    const freeBtn = new FakeElement({ 'data-ref': btnRef })
    initLuInput(new FakeElement().append(freeInput, freeBtn), { ...base, value: 'fallback' })
    freeBtn.dispatchEvent(new Event('click'))
    expect([freeInput.value, freeBtn.style.display]).toEqual(['', 'none'])

    const pwdInput = new FakeElement({ 'data-ref': inputRef })
    const pwdRoot = new FakeElement().append(pwdInput, new FakeElement({ 'data-ref': btnRef }))
    mountControlled(initLuInput, pwdRoot, { ...base, type: 'password', modelValue: 's3cr3t' })
    expect([pwdInput.value, pwdInput.getAttribute('value')]).toEqual(['s3cr3t', null])
  })

  it('LuTextarea: SSR body + controlled/uncontrolled + clear + reset', async () => {
    const res = await compileFixture(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuTextarea from '@vue-static-template/lulu/LuTextarea.vue'
const note = ref('initial draft')
</script>
<template><LuTextarea v-model="note" :clearable="true" /><LuTextarea value="archived" :disabled="true" /></template>`)

    expect(res.body).toContain('>initial draft</textarea>')
    expect(res.body).toContain('>archived</textarea>')
    const script = res.scripts.find((s) => s.fileName.includes('lu-textarea'))!
    expect(script.code).toContain('useModel(')

    const initLuTextarea = loadInitFn(script.code)
    const block = res.body.split('lu-textarea-field')[1]!
    const form = new FakeElement()
    const taEl = new FakeElement(
      { 'data-ref': findRef(block, 'textarea'), value: 'initial draft' },
      form,
    )
    const clearBtn = new FakeElement({ 'data-ref': findRef(block, 'button') })
    const emittedInput: unknown[] = []
    let clearCount = 0
    const { handle, emittedModel } = mountControlled(
      initLuTextarea,
      new FakeElement().append(taEl, clearBtn),
      {
        modelValue: 'initial draft',
        value: '',
        clearable: true,
        disabled: false,
        readonly: false,
        onInput: (v: unknown) => emittedInput.push(v),
        onClear: () => clearCount++,
      },
    )

    taEl.value = 'edited'
    taEl.dispatchEvent(new Event('input'))
    expect([emittedModel, emittedInput]).toEqual([['edited'], ['edited']])

    handle.update?.({ modelValue: 'from parent' })
    expect(taEl.value).toBe('from parent')

    clearBtn.dispatchEvent(new Event('click'))
    expect([taEl.value, clearCount, emittedModel]).toEqual(['', 1, ['edited', '']])

    form.dispatchEvent(new Event('reset'))
    expect([taEl.value, emittedModel]).toEqual(['initial draft', ['edited', '', 'initial draft']])
  })

  it('LuSwitch: preserves modelValue ?? checked precedence in SSR and runtime', async () => {
    const res = await compileFixture(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuSwitch from '@vue-static-template/lulu/LuSwitch.vue'
const onFlag = ref(true)
const offFlag = ref(false)
</script>
<template><div class="ctrl-on"><LuSwitch v-model="onFlag" :show-status="true" /></div><div class="ctrl-false"><LuSwitch v-model="offFlag" :checked="true" :show-status="true" /></div><div class="unctrl-on"><LuSwitch :checked="true" :show-status="true" /></div><div class="unctrl-off"><LuSwitch :show-status="true" /></div></template>`)

    const block = sliceBetween(res.body, 'ctrl-on', '</div>\n')
    expect(block).toContain('aria-checked="true"')
    expect(sliceBetween(res.body, 'ctrl-false', '</div>\n')).toContain('aria-checked="false"')
    expect(sliceBetween(res.body, 'unctrl-on', '</div>\n')).toContain('aria-checked="true"')
    expect(sliceBetween(res.body, 'unctrl-off', '</div>\n')).toContain('aria-checked="false"')

    const script = res.scripts.find((s) => s.fileName.includes('lu-switch'))!
    expect(script.code).toContain('useModel(')
    const initLuSwitch = loadInitFn(script.code)
    const inputEl = new FakeElement({ 'data-ref': findRef(block, 'input') })
    const btnEl = new FakeElement({ 'data-ref': findRef(block, 'button') })
    const statusEl = new FakeElement({ 'data-ref': findRef(block, 'span') })
    const emittedChange: unknown[] = []
    const base = { disabled: false, label: '', onLabel: '已开启', offLabel: '已关闭' }
    const { handle, emittedModel } = mountControlled(
      initLuSwitch,
      new FakeElement().append(inputEl, btnEl, statusEl),
      {
        ...base,
        modelValue: false,
        checked: true,
        onChange: (v: unknown) => emittedChange.push(v),
      },
    )

    expect([btnEl.getAttribute('aria-checked'), statusEl.textContent]).toEqual(['false', '已关闭'])
    expect(btnEl.getAttribute('class')).not.toContain('lu-switch--on')

    btnEl.dispatchEvent(new Event('click'))
    expect([emittedModel, emittedChange, inputEl.checked]).toEqual([[true], [true], true])
    expect(btnEl.getAttribute('aria-checked')).toBe('true')
    expect(btnEl.getAttribute('class')).toContain('lu-switch--on')

    handle.update?.({ modelValue: false })
    await Promise.resolve()
    expect([btnEl.getAttribute('aria-checked'), inputEl.checked, statusEl.textContent]).toEqual([
      'false',
      false,
      '已关闭',
    ])

    const freeBtn = new FakeElement({ 'data-ref': findRef(block, 'button') })
    initLuSwitch(new FakeElement().append(freeBtn), { ...base, checked: true })
    expect(freeBtn.getAttribute('aria-checked')).toBe('true')
    expect(freeBtn.getAttribute('class')).toContain('lu-switch--on')
  })

  it('LuSelect: SSR selected option + controlled/uncontrolled + change + reset', async () => {
    const res = await compileFixture(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuSelect from '@vue-static-template/lulu/LuSelect.vue'
const env = ref('staging')
const options = [{ value: 'prod', label: 'Production' }, { value: 'staging', label: 'Staging' }]
</script>
<template><div class="ctrl"><LuSelect v-model="env" :options="options" placeholder="请选择" /></div><div class="unctrl"><LuSelect value="prod" :options="options" placeholder="请选择" /></div><div class="empty"><LuSelect :options="options" placeholder="请选择" /></div></template>`)

    const ctrl = sliceBetween(res.body, 'ctrl', '</select>')
    expect(ctrl).toMatch(/<option[^>]*value="staging"[^>]*selected/)
    expect(ctrl).not.toMatch(/<option[^>]*value=""[^>]*selected/)
    expect(sliceBetween(res.body, 'unctrl', '</select>')).toMatch(
      /<option[^>]*value="prod"[^>]*selected/,
    )
    expect(sliceBetween(res.body, 'empty', '</select>')).toMatch(
      /<option[^>]*value=""[^>]*selected/,
    )

    const script = res.scripts.find((s) => s.fileName.includes('lu-select'))!
    expect(script.code).toContain('useModel(')
    const form = new FakeElement()
    const selectEl = new FakeElement(
      { 'data-ref': findRef(ctrl, 'select'), value: 'staging' },
      form,
    )
    const emittedChange: unknown[] = []
    const { handle, emittedModel } = mountControlled(
      loadInitFn(script.code),
      new FakeElement().append(selectEl),
      { modelValue: 'staging', value: '', onChange: (v: unknown) => emittedChange.push(v) },
    )

    selectEl.value = 'prod'
    selectEl.dispatchEvent(new Event('change'))
    expect([emittedModel, emittedChange]).toEqual([['prod'], ['prod']])

    handle.update?.({ modelValue: 'staging' })
    expect(selectEl.value).toBe('staging')

    selectEl.value = 'prod'
    selectEl.dispatchEvent(new Event('change'))
    form.dispatchEvent(new Event('reset'))
    expect(selectEl.value).toBe('staging')
  })

  it('LuRange: SSR clamping/snapping + controlled/uncontrolled + reset', async () => {
    const res = await compileFixture(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuRange from '@vue-static-template/lulu/LuRange.vue'
const threshold = ref(150)
</script>
<template><div class="ctrl"><LuRange v-model="threshold" :min="0" :max="100" :step="5" unit="%" /></div><div class="unctrl"><LuRange :value="65" :min="0" :max="100" :step="2" unit="%" /></div></template>`)

    const ctrlHtml = sliceBetween(res.body, 'ctrl', 'lu-range-scale')
    const unctrlHtml = sliceBetween(res.body, 'unctrl', 'lu-range-scale')
    expect(ctrlHtml).toContain('100%')
    expect(ctrlHtml).toContain('value="100"')
    expect(unctrlHtml).toContain('66%')
    expect(unctrlHtml).toContain('value="66"')

    const script = res.scripts.find((s) => s.fileName.includes('lu-range'))!
    expect(script.code).toContain('useModel(')
    const form = new FakeElement()
    const outputEl = new FakeElement({ 'data-ref': findRef(ctrlHtml, 'output') })
    const trackEl = new FakeElement({ 'data-ref': findRef(ctrlHtml, 'div') })
    const inputEl = new FakeElement({ 'data-ref': findRef(ctrlHtml, 'input'), value: '100' }, form)
    const emittedChange: unknown[] = []
    const { handle, emittedModel } = mountControlled(
      loadInitFn(script.code, { clampRangeValue, computeRangePercent }),
      new FakeElement().append(outputEl, trackEl, inputEl),
      {
        modelValue: 150,
        value: 50,
        min: 0,
        max: 100,
        step: 5,
        unit: '%',
        onChange: (v: unknown) => emittedChange.push(v),
      },
    )

    expect([outputEl.textContent, trackEl.getAttribute('style')]).toEqual([
      '100%',
      '--_range-percent: 100%',
    ])
    inputEl.value = '73'
    inputEl.dispatchEvent(new Event('input'))
    expect([emittedModel, emittedChange, outputEl.textContent]).toEqual([[75], [75], '75%'])

    handle.update?.({ modelValue: -20 })
    await Promise.resolve()
    expect([outputEl.textContent, inputEl.value]).toEqual(['0%', '0'])

    form.dispatchEvent(new Event('reset'))
    expect([outputEl.textContent, emittedModel]).toEqual(['100%', [75, 100]])
  })
})
