import { describe, expect, it } from 'vitest'
import {
  assertDualModeParity,
  forceSignalSfc,
  mountCompiledSfc,
  snapshotDom,
} from '../helpers/compile-runner.js'

describe('Dual-mode differential parity (0 B erasure vs forced signal runtime)', () => {
  it('triple consecutive mutations in one handler yield identical DOM and derived values', async () => {
    const sfc = `<script setup lang="ts">
const count = ref(0)
const doubled = computed(() => count.value * 2)
function triple() {
  count.value++
  count.value++
  count.value++
}
</script>
<template>
  <span class="val">{{ count }}:{{ doubled }}</span>
  <button class="btn" @click="triple">+3</button>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      expect(doc.querySelector('.val')!.textContent).toBe('0:0')
      doc.querySelector('.btn')!.click()
      expect(doc.querySelector('.val')!.textContent).toBe('3:6')
      doc.querySelector('.btn')!.click()
      expect(doc.querySelector('.val')!.textContent).toBe('6:12')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('event trigger counts match across @click, @click.once, and @input', async () => {
    const sfc = `<script setup lang="ts">
const clicks = ref(0)
const onceClicks = ref(0)
const inputs = ref(0)
function onClick() {
  clicks.value++
}
function onOnce() {
  onceClicks.value++
}
function onInput() {
  inputs.value++
}
</script>
<template>
  <button class="c" @click="onClick">c</button>
  <button class="o" @click.once="onOnce">o</button>
  <input class="i" @input="onInput" />
  <p class="out">{{ clicks }}:{{ onceClicks }}:{{ inputs }}</p>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      doc.querySelector('.c')!.click()
      doc.querySelector('.c')!.click()
      doc.querySelector('.o')!.click()
      doc.querySelector('.o')!.click()
      doc.querySelector('.i')!.typeInput('a')
      doc.querySelector('.i')!.typeInput('ab')
      expect(doc.querySelector('.out')!.textContent).toBe('2:1:2')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('dynamic v-if useTemplateRef binds and clears synchronously in both modes', async () => {
    const sfc = `<script setup lang="ts">
const show = ref(false)
const panel = useTemplateRef('panel')
const status = ref('init')
function toggle() {
  show.value = !show.value
  status.value = panel.value ? 'present:' + panel.value.tagName : 'null'
}
</script>
<template>
  <section v-if="show" ref="panel" class="panel">ok</section>
  <button class="toggle" @click="toggle">t</button>
  <span class="status">{{ status }}</span>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      expect(doc.querySelector('.panel')).toBeNull()
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).not.toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('present:SECTION')
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('null')
      doc.querySelector('.toggle')!.click()
      expect(doc.querySelector('.panel')).not.toBeNull()
      expect(doc.querySelector('.status')!.textContent).toBe('present:SECTION')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('preserves form input node identity, value, and caret selection across unrelated updates', async () => {
    const sfc = `<script setup lang="ts">
const draft = ref('hello world')
const badge = ref(0)
function bump() {
  badge.value++
}
</script>
<template>
  <input class="field" v-model="draft" />
  <textarea class="area" v-model="draft"></textarea>
  <span class="badge">{{ badge }}</span>
  <button class="bump" @click="bump">+</button>
</template>`

    const { autoApp, signalApp } = await assertDualModeParity(sfc, (doc) => {
      const input = doc.querySelector('.field')!
      const area = doc.querySelector('.area')!
      input.focus()
      input.typeInput('abcde', 2)
      doc.querySelector('.bump')!.click()
      expect(doc.querySelector('.field')).toBe(input)
      expect(doc.querySelector('.area')).toBe(area)
      expect(input.value).toBe('abcde')
      expect(input.selectionStart).toBe(2)
      expect(input.selectionEnd).toBe(2)
      expect(doc.activeElement).toBe(input)
      expect(doc.querySelector('.badge')!.textContent).toBe('1')
    })

    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])
  })

  it('propagates thrown handler exceptions identically and leaves subsequent clicks functional', async () => {
    const sfc = `<script setup lang="ts">
const count = ref(0)
const failed = ref(false)
function maybeBoom() {
  count.value++
  if (count.value === 1) {
    failed.value = true
    throw new Error('handler-boom')
  }
}
</script>
<template>
  <button class="go" @click="maybeBoom">{{ count }}:{{ failed }}</button>
</template>`

    const autoApp = await mountCompiledSfc(sfc)
    const signalApp = await mountCompiledSfc(forceSignalSfc(sfc))
    expect(autoApp.npmImports).toEqual([])
    expect(signalApp.npmImports).toEqual(['@vue-static-template/core/reactivity'])

    expect(() => autoApp.doc.querySelector('.go')!.click()).toThrow('handler-boom')
    expect(() => signalApp.doc.querySelector('.go')!.click()).toThrow('handler-boom')
    expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))

    autoApp.doc.querySelector('.go')!.click()
    signalApp.doc.querySelector('.go')!.click()
    expect(autoApp.doc.querySelector('.go')!.textContent).toBe('2:true')
    expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))
  })
})
