import { describe, expect, it } from 'vitest'
import {
  analyzeEntryRequiredProps,
  checkSfc,
  compilePage,
  compileSfc,
  effect,
  inspectSfcReactivity,
  ref,
  useModel,
  validateEntryRequiredProps,
} from '../../../src/index.js'
import { compilePage as compilePageBrowser } from '../../../src/browser.js'
import { parseScriptAst } from '../../../src/utils/ast.js'
import { createMemoryResolver } from '../../helpers.js'
import { mountCompiledPage, mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

const TEXT_INPUT_SFC = `<script setup lang="ts">
const text = defineModel<string>({ default: 'hi' })
function clear() { text.value = '' }
</script>
<template>
  <div class="field">
    <input class="in" v-model="text" />
    <span class="val">{{ text }}</span>
    <button class="clear" type="button" @click="clear">clear</button>
  </div>
</template>`

const MODAL_SFC = `<script setup lang="ts">
const { title = 'Dialog' } = defineProps<{ title?: string }>()
const open = defineModel<boolean>('open', { default: false })
function close() { open.value = false }
</script>
<template>
  <section class="modal" v-show="open">
    <h2>{{ title }}</h2>
    <span class="state">{{ open ? 'shown' : 'hidden' }}</span>
    <button class="close-btn" type="button" @click="close">Close</button>
  </section>
</template>`

describe('defineModel runtime helper (useModel)', () => {
  it('syncs bidirectionally in controlled mode and preserves falsy values', () => {
    const parent = ref<string | undefined>('hello')
    const emitted: Array<string | undefined> = []
    const observed: Array<string | undefined> = []
    const model = useModel<string | undefined>(
      () => parent.value,
      (v) => {
        emitted.push(v)
        parent.value = v
      },
      'fallback',
      () => true,
    )
    effect(() => {
      observed.push(model.value)
    })

    expect(model.value).toBe('hello')
    model.value = 'world'
    expect(model.value).toBe('world')
    expect(parent.value).toBe('world')
    expect(emitted).toEqual(['world'])
    expect(observed).toEqual(['hello', 'world'])

    parent.value = ''
    expect(model.value).toBe('')
    expect(emitted).toEqual(['world'])

    parent.value = undefined
    expect(model.value).toBe('fallback')
  })

  it('acts as an independent reactive local ref in uncontrolled mode', () => {
    const model = useModel<string>(
      () => undefined,
      undefined,
      'init',
      () => false,
    )
    const seen: string[] = []
    effect(() => {
      seen.push(model.value)
    })
    expect(model.value).toBe('init')
    model.value = 'edited'
    expect(model.value).toBe('edited')
    expect(seen).toEqual(['init', 'edited'])
  })
})

describe('defineModel controlled & uncontrolled compilation and DOM execution', () => {
  for (const signalParent of [false, true]) {
    it(`supports controlled default v-model & named v-model:open (${signalParent ? 'signal' : 'erased'} parent)`, async () => {
      const files = {
        '/src/components/TextInput.vue': TEXT_INPUT_SFC,
        '/src/components/ModalBox.vue': MODAL_SFC,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref${signalParent ? ', watchEffect' : ''} } from 'vite-plugin-vue-static'
import TextInput from '../components/TextInput.vue'
import ModalBox from '../components/ModalBox.vue'
const name = ref('Alice')
const isOpen = ref(false)
${signalParent ? 'watchEffect(() => {})' : ''}
function resetName() { name.value = 'Reset' }
function openModal() { isOpen.value = true }
</script>
<template>
  <main>
    <TextInput v-model="name" />
    <span class="parent-name">{{ name }}</span>
    <button class="reset" type="button" @click="resetName">reset</button>
    <ModalBox title="Settings" v-model:open="isOpen" />
    <span class="parent-open">{{ isOpen ? 'yes' : 'no' }}</span>
    <button class="open-btn" type="button" @click="openModal">open</button>
  </main>
</template>`,
      }

      const resolver = createMemoryResolver(files)
      for (const runCompile of [compilePage, compilePageBrowser]) {
        const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
        expect(res.html).toContain('value="Alice"')
        expect(res.html).toContain('>Alice</span>')
        expect(res.html).toContain('Settings')
        expect(res.html).toContain('>hidden</span>')
        expect(res.html).toContain('>no</span>')
        const childJs = res.scripts.find((s) => s.fileName.includes('text-input'))?.code ?? ''
        expect(parseScriptAst(childJs).error).toBeNull()
        expect(childJs).toContain('useModel(')
        expect(childJs).toContain('onUpdateModelValue')
      }

      const app = await mountCompiledPage(files)
      const input = app.doc.querySelector('.in')!
      const childVal = () => app.doc.querySelector('.val')!.textContent
      const parentVal = () => app.doc.querySelector('.parent-name')!.textContent
      const modalState = () => app.doc.querySelector('.state')!.textContent
      const parentOpen = () => app.doc.querySelector('.parent-open')!.textContent

      expect(input.value).toBe('Alice')
      expect(childVal()).toBe('Alice')
      expect(parentVal()).toBe('Alice')

      input.value = 'Bob'
      input.dispatchEvent('input')
      expect(childVal()).toBe('Bob')
      expect(parentVal()).toBe('Bob')

      app.doc.querySelector('.clear')!.click()
      expect(input.value).toBe('')
      expect(childVal()).toBe('')
      expect(parentVal()).toBe('')

      app.doc.querySelector('.reset')!.click()
      expect(parentVal()).toBe('Reset')
      expect(childVal()).toBe('Reset')
      expect(input.value).toBe('Reset')

      expect(modalState()).toBe('hidden')
      expect(parentOpen()).toBe('no')
      app.doc.querySelector('.open-btn')!.click()
      expect(parentOpen()).toBe('yes')
      expect(modalState()).toBe('shown')
      app.doc.querySelector('.close-btn')!.click()
      expect(modalState()).toBe('hidden')
      expect(parentOpen()).toBe('no')
    })
  }

  it('supports uncontrolled standalone component (with default) alongside a controlled instance', async () => {
    const files = {
      '/src/components/TextInput.vue': TEXT_INPUT_SFC,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import TextInput from '../components/TextInput.vue'
const bound = ref('Bound')
</script>
<template>
  <main>
    <div class="ctrl"><TextInput v-model="bound" /></div>
    <div class="free"><TextInput /></div>
    <span class="parent">{{ bound }}</span>
  </main>
</template>`,
    }

    const app = await mountCompiledPage(files)
    expect(app.pageResult.scripts.filter((s) => s.fileName.includes('text-input'))).toHaveLength(1)

    const [ctrlIn, freeIn] = app.doc.querySelectorAll('.in')
    const [ctrlVal, freeVal] = app.doc.querySelectorAll('.val')
    expect(ctrlIn!.value).toBe('Bound')
    expect(ctrlVal!.textContent).toBe('Bound')
    expect(freeIn!.value).toBe('hi')
    expect(freeVal!.textContent).toBe('hi')

    freeIn!.value = 'LocalOnly'
    freeIn!.dispatchEvent('input')
    expect(freeVal!.textContent).toBe('LocalOnly')
    expect(app.doc.querySelector('.parent')!.textContent).toBe('Bound')

    ctrlIn!.value = 'Synced'
    ctrlIn!.dispatchEvent('input')
    expect(ctrlVal!.textContent).toBe('Synced')
    expect(app.doc.querySelector('.parent')!.textContent).toBe('Synced')
    expect(freeVal!.textContent).toBe('LocalOnly')
  })

  it('compiles and executes standalone root SFC via compileSfc with default and passed props', async () => {
    const appDefault = await mountCompiledSfc(TEXT_INPUT_SFC, '/src/TextInput.vue')
    expect(appDefault.html).toContain('value="hi"')
    expect(appDefault.doc.querySelector('.val')!.textContent).toBe('hi')
    const input = appDefault.doc.querySelector('.in')!
    input.value = 'Typed'
    input.dispatchEvent('input')
    expect(appDefault.doc.querySelector('.val')!.textContent).toBe('Typed')

    const withPassed = await compileSfc(TEXT_INPUT_SFC, '/src/TextInput.vue', {
      props: { modelValue: 'FromProps' },
      format: false,
    })
    expect(withPassed.html).toContain('value="FromProps"')
    expect(withPassed.html).toContain('>FromProps</span>')
  })

  it('supports kebab-case named model, coexisting defineEmits, computed, and nested forwarding', async () => {
    const files = {
      '/src/components/TextInput.vue': TEXT_INPUT_SFC,
      '/src/components/WrappedInput.vue': `<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import TextInput from './TextInput.vue'
const firstName = defineModel<string>('first-name', { default: 'Ada' })
const emit = defineEmits<{ saved: [name: string] }>()
const upper = computed(() => firstName.value.toUpperCase())
function save() { emit('saved', upper.value) }
</script>
<template>
  <div>
    <TextInput v-model="firstName" />
    <span class="up">{{ upper }}</span>
    <button class="save" type="button" @click="save">save</button>
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import WrappedInput from '../components/WrappedInput.vue'
const user = ref('Grace')
const lastSaved = ref('')
function onSaved(v: string) { lastSaved.value = v }
function reset() { user.value = 'Linus' }
</script>
<template>
  <main>
    <WrappedInput v-model:first-name="user" @saved="onSaved" />
    <span class="u">{{ user }}</span>
    <span class="s">{{ lastSaved }}</span>
    <button class="rst" type="button" @click="reset">rst</button>
  </main>
</template>`,
    }

    const app = await mountCompiledPage(files)
    expect(app.html).toContain('>GRACE</span>')
    const input = app.doc.querySelector('.in')!
    expect(input.value).toBe('Grace')

    input.value = 'Alan'
    input.dispatchEvent('input')
    expect(app.doc.querySelector('.up')!.textContent).toBe('ALAN')
    expect(app.doc.querySelector('.u')!.textContent).toBe('Alan')

    app.doc.querySelector('.save')!.click()
    expect(app.doc.querySelector('.s')!.textContent).toBe('ALAN')

    app.doc.querySelector('.rst')!.click()
    expect(input.value).toBe('Linus')
    expect(app.doc.querySelector('.up')!.textContent).toBe('LINUS')
  })
})

describe('defineModel required prop checking, checkSfc, and validation diagnostics', () => {
  it('checks required: true models in analyzeEntryRequiredProps & validateEntryRequiredProps', () => {
    const src = `<script setup lang="ts">
const { id } = defineProps<{ id: number }>()
const value = defineModel<string>({ required: true })
const open = defineModel<boolean>('open', { required: true })
const note = defineModel<string>('note', { default: '' })
</script>
<template><p>{{ id }}:{{ value }}:{{ open }}:{{ note }}</p></template>`

    const info = analyzeEntryRequiredProps(src, '/src/Form.vue')
    expect(info.propNames).toEqual(expect.arrayContaining(['id', 'modelValue', 'open', 'note']))
    expect(info.requiredPropNames).toEqual(expect.arrayContaining(['id', 'modelValue', 'open']))
    expect(info.requiredPropNames).not.toContain('note')

    const missing = validateEntryRequiredProps({
      source: src,
      filePath: '/src/Form.vue',
      props: { id: 1 },
    })
    expect(missing.map((d) => d.code)).toEqual(['MISSING_REQUIRED_PROP', 'MISSING_REQUIRED_PROP'])
    expect(missing.map((d) => d.message).join('\n')).toContain('"modelValue"')
    expect(missing.map((d) => d.message).join('\n')).toContain('"open"')

    expect(
      validateEntryRequiredProps({
        source: src,
        filePath: '/src/Form.vue',
        props: { id: 0, modelValue: '', open: false },
      }),
    ).toEqual([])

    const modelOnly = validateEntryRequiredProps({
      source: `<script setup lang="ts">\nconst value = defineModel<string>({ required: true })\n</script>\n<template><input v-model="value" /></template>`,
      filePath: '/src/OnlyModel.vue',
      props: {},
    })
    expect(modelOnly).toHaveLength(1)
    expect(modelOnly[0]!.code).toBe('MISSING_REQUIRED_PROP')
    expect(modelOnly[0]!.line).toBe(2)
  })

  it('passes checkSfc with zero false positives and reports DEFINE_MODEL in reactivity report', () => {
    expect(checkSfc(TEXT_INPUT_SFC, { filename: '/src/TextInput.vue' })).toMatchObject({
      errors: [],
      warnings: [],
    })
    expect(checkSfc(MODAL_SFC, { filename: '/src/Modal.vue' })).toMatchObject({
      errors: [],
      warnings: [],
    })
    const report = inspectSfcReactivity(TEXT_INPUT_SFC, { filename: '/src/TextInput.vue' })
    expect(report.mode).toBe('runtime')
    expect(report.usesRuntime).toBe(true)
    expect(report.reasons.some((r) => r.code === 'DEFINE_MODEL')).toBe(true)
  })

  it('rejects forbidden defineModel forms with clear INVALID_DEFINE_MODEL diagnostic and hint', () => {
    const invalidCases: Array<{ label: string; script: string; expectedCode?: string }> = [
      {
        label: 'array destructuring [model, modifiers]',
        script: `const [model, modifiers] = defineModel<string>()\nvoid model; void modifiers`,
      },
      {
        label: 'get transformer option',
        script: `const model = defineModel<string>({ get(v) { return v } })\nvoid model`,
      },
      {
        label: 'set transformer option',
        script: `const open = defineModel<boolean>('open', { set: (v) => v })\nvoid open`,
      },
      {
        label: 'non-string-literal model name',
        script: `const key = 'open'\nconst open = defineModel<boolean>(key)\nvoid open`,
      },
      { label: 'bare defineModel() without binding', script: `defineModel<string>()` },
      {
        label: 'nested defineModel() call',
        script: `function make() { return defineModel<string>() }\nvoid make`,
      },
      {
        label: 'duplicate default defineModel',
        script: `const a = defineModel<string>()\nconst b = defineModel<string>('modelValue')\nvoid a; void b`,
      },
      {
        label: 'duplicate named defineModel (kebab vs camel)',
        script: `const a = defineModel<string>('first-name')\nconst b = defineModel<string>('firstName')\nvoid a; void b`,
      },
      {
        label: 'multi-declarator defineModel',
        script: `const a = defineModel<string>('a'), b = defineModel<string>('b')\nvoid a; void b`,
        expectedCode: 'NO_MULTI_DECLARATOR_MACRO',
      },
    ]

    for (const c of invalidCases) {
      const sfc = `<script setup lang="ts">\n${c.script}\n</script>\n<template><div /></template>`
      const res = checkSfc(sfc, { filename: '/src/Invalid.vue' })
      const expectedCode = c.expectedCode ?? 'INVALID_DEFINE_MODEL'
      const diag = res.errors.find((d) => d.code === expectedCode)
      expect(diag, `expected ${expectedCode} for: ${c.label}`).toBeDefined()
      expect(diag!.hint, `expected hint for: ${c.label}`).toBeTruthy()
    }
  })
})
