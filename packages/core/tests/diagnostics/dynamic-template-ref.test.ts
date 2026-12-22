import { describe, expect, it } from 'vitest'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

const ERASED_SFC = `<script setup lang="ts">
import { ref, useTemplateRef } from '@vue-static-template/core'

const visible = ref(false)
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const focusLog = ref('none')

function open() {
  visible.value = true
  const el = inputEl.value
  if (el) {
    el.focus()
    focusLog.value = 'focused:' + el.tagName
  } else {
    focusLog.value = 'missing'
  }
}

function close() {
  visible.value = false
  focusLog.value = inputEl.value === null ? 'cleared' : 'stale'
}
</script>

<template>
  <button class="open" @click="open">Open</button>
  <button class="close" @click="close">Close</button>
  <span class="log">{{ focusLog }}</span>
  <input v-if="visible" ref="inputEl" class="field" />
</template>
`

const SIGNAL_SFC = `<script setup lang="ts">
import { ref, useTemplateRef } from '@vue-static-template/core'

const visible = ref(false)
const extra = ref({ tag: 'x' })
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const focusLog = ref('none')

function open() {
  visible.value = true
  extra.value.tag = 'opened'
  const el = inputEl.value
  if (el) {
    el.focus()
    focusLog.value = 'focused:' + el.tagName
  } else {
    focusLog.value = 'missing'
  }
}

function close() {
  visible.value = false
  focusLog.value = inputEl.value === null ? 'cleared' : 'stale'
}
</script>

<template>
  <button class="open" @click="open">Open</button>
  <button class="close" @click="close">Close</button>
  <span class="log">{{ focusLog }}</span>
  <input v-if="visible" ref="inputEl" class="field" />
</template>
`

async function runScenario(sfc: string) {
  const { doc, pageResult } = await mountCompiledPage({ '/src/pages/index.vue': sfc })
  const openBtn = doc.querySelector('.open')!
  const closeBtn = doc.querySelector('.close')!
  const log = doc.querySelector('.log')!

  expect(doc.querySelector('.field')).toBeNull()
  expect(log.textContent).toBe('none')

  openBtn.click()
  const input = doc.querySelector('.field')
  expect(input).not.toBeNull()
  expect(doc.activeElement).toBe(input)
  expect(log.textContent).toBe('focused:INPUT')

  closeBtn.click()
  expect(doc.querySelector('.field')).toBeNull()
  expect(log.textContent).toBe('cleared')

  return pageResult
}

describe('dynamic useTemplateRef inside v-if parity across both compilation modes', () => {
  it('synchronously binds and clears template refs in both 0 B erased and signal modes', async () => {
    const erasedResult = await runScenario(ERASED_SFC)
    const signalResult = await runScenario(SIGNAL_SFC)

    expect(erasedResult.npmImports).toEqual([])
    expect(signalResult.npmImports).toContain('@vue-static-template/core/reactivity')
  })

  it('synchronously binds and clears template refs inside dynamic v-for in both modes', async () => {
    for (const useSignal of [false, true]) {
      const extraState = useSignal ? `const meta = ref({ active: true })\n` : ''
      const extraMut = useSignal ? `meta.value.active = !meta.value.active\n` : ''
      const { doc, pageResult } = await mountCompiledPage({
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref, useTemplateRef } from '@vue-static-template/core'
const count = ref(0)
${extraState}const rowEl = useTemplateRef<HTMLDivElement>('rowEl')
const log = ref('none')
function add() {
  count.value = 1
  ${extraMut}log.value = rowEl.value ? 'found:' + rowEl.value.textContent : 'missing'
}
function clear() {
  count.value = 0
  log.value = rowEl.value === null ? 'cleared' : 'stale'
}
</script>
<template>
  <button class="add" @click="add">Add</button>
  <button class="clear" @click="clear">Clear</button>
  <span class="log">{{ log }}</span>
  <div v-for="i in count" :key="i" ref="rowEl" class="row">row-{{ i }}</div>
</template>`,
      })

      expect(doc.querySelector('.row')).toBeNull()
      doc.querySelector('.add')!.click()
      expect(doc.querySelector('.log')!.textContent).toBe('found:row-1')
      doc.querySelector('.clear')!.click()
      expect(doc.querySelector('.log')!.textContent).toBe('cleared')
      if (useSignal) {
        expect(pageResult.npmImports).toContain('@vue-static-template/core/reactivity')
        expect(pageResult.npmImports).toContain('@vue-static-template/core/dom')
      } else {
        expect(pageResult.npmImports).toEqual(['@vue-static-template/core/dom'])
      }
    }
  })

  it('resolves root element ref when a single-root child component has static v-if="true" and ref', async () => {
    const { doc } = await mountCompiledPage({
      '/src/components/Panel.vue': `<script setup lang="ts">
import { ref, useTemplateRef } from '@vue-static-template/core'
const panelEl = useTemplateRef<HTMLDivElement>('panelEl')
const status = ref('idle')
function inspect() {
  status.value = panelEl.value ? 'ok:' + panelEl.value.tagName : 'null'
}
</script>
<template>
  <div v-if="true" ref="panelEl" class="panel">
    <button class="check" @click="inspect">{{ status }}</button>
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Panel from '../components/Panel.vue'
</script>
<template><Panel /></template>`,
    })

    doc.querySelector('.check')!.click()
    expect(doc.querySelector('.check')!.textContent).toBe('ok:DIV')
  })
})
