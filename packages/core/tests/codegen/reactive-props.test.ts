import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePage as compilePageBrowser } from '../../src/browser.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import { createMemoryResolver } from '../helpers.js'

function getScript(res: Awaited<ReturnType<typeof compilePage>>, fileName: string): string {
  return res.scripts.find((s) => s.fileName === fileName)?.code ?? ''
}

describe('Parent -> Child reactive props (Node & Browser)', () => {
  it('keeps static-only child at 0 B JS while upgrading dynamic call site on the same page', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuBadge.vue': `<script setup lang="ts">
const { count = 0, variant = 'default' } = defineProps<{
  count?: number
  variant?: string
}>()
</script>
<template>
  <span class="lu-badge" :class="variant">{{ count }}</span>
</template>`,
      '/src/pages/static-only.vue': `<script setup lang="ts">
import LuBadge from '../components/LuBadge.vue'
</script>
<template><LuBadge :count="5" variant="danger" /></template>`,
      '/src/pages/mixed.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuBadge from '../components/LuBadge.vue'
const unread = ref(3)
function bump() {
  unread.value++
}
</script>
<template>
  <main>
    <LuBadge :count="5" variant="static" />
    <LuBadge :count="unread" variant="live" />
    <button type="button" @click="bump">+</button>
  </main>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const staticRes = await runCompile({
        entryFile: '/src/pages/static-only.vue',
        resolver,
        format: false,
      })
      expect(staticRes.scripts).toEqual([])
      expect(staticRes.npmImports).toEqual([])
      expect(staticRes.html).not.toContain('data-c=')
      expect(staticRes.html).toContain('>5</span>')

      const mixed = await runCompile({
        entryFile: '/src/pages/mixed.vue',
        resolver,
        format: false,
      })
      expect(mixed.npmImports).toEqual([])
      expect(mixed.html).toContain('>5</span>')
      expect(mixed.html).toContain('>3</span>')
      expect(mixed.html.match(/data-c="lu-badge-/g)?.length).toBe(1)

      const pageJs = getScript(mixed, 'assets/js/pages/index.js')
      const badgeJs = getScript(mixed, 'assets/js/components/lu-badge.js')
      expect(parseScriptAst(pageJs).error).toBeNull()
      expect(parseScriptAst(badgeJs).error).toBeNull()
      expect(pageJs).toContain('let __child1')
      expect(pageJs).toContain('__child1?.update({ count: unread })')
      expect(badgeJs).toContain('export function initLuBadge(root, { count = 0 } = {})')
      expect(badgeJs).toContain('update(__next)')
      expect(badgeJs).not.toContain('@vue-static-template/core/reactivity')
    }
  })

  it('supports all 4 Parent x Child quadrants including v-model:open and watch(() => open)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuDialog.vue': `<script setup lang="ts">
import { useTemplateRef, watch } from 'vite-plugin-vue-static'
const { open = false, title = 'Modal' } = defineProps<{ open?: boolean; title?: string }>()
const emit = defineEmits<{ 'update:open': [v: boolean] }>()
const dialogEl = useTemplateRef<HTMLDialogElement>('dialog')
watch(() => open, (open) => {
  if (open) dialogEl.value?.showModal()
  else dialogEl.value?.close()
})
function onClose() {
  emit('update:open', false)
}
</script>
<template>
  <dialog ref="dialog" @close="onClose"><h3>{{ title }}</h3><p>{{ open }}</p></dialog>
</template>`,
      '/src/components/ErasedMeter.vue': `<script setup lang="ts">
const { value = 0 } = defineProps<{ value?: number }>()
</script>
<template><meter :value="value" max="100"></meter></template>`,
      '/src/pages/erased-to-signal.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuDialog from '../components/LuDialog.vue'
const open = ref(false)
async function saveAndOpen() {
  await Promise.resolve()
  open.value = true
}
</script>
<template>
  <div>
    <button type="button" @click="saveAndOpen">Open</button>
    <LuDialog v-model:open="open" title="Saved" />
  </div>
</template>`,
      '/src/pages/signal-to-both.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import LuDialog from '../components/LuDialog.vue'
import ErasedMeter from '../components/ErasedMeter.vue'
const open = ref(false)
const score = ref(40)
watch(score, () => {})
function trigger() {
  open.value = true
  score.value = 90
}
</script>
<template>
  <div>
    <button type="button" @click="trigger">Go</button>
    <LuDialog v-model:open="open" />
    <ErasedMeter :value="score" />
  </div>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      // Erased Parent -> Signal Child
      const e2s = await runCompile({
        entryFile: '/src/pages/erased-to-signal.vue',
        resolver,
        format: false,
      })
      const e2sPageJs = getScript(e2s, 'assets/js/pages/index.js')
      const dialogJs = getScript(e2s, 'assets/js/components/lu-dialog.js')
      expect(parseScriptAst(e2sPageJs).error).toBeNull()
      expect(parseScriptAst(dialogJs).error).toBeNull()
      // Parent stays 0 B erased!
      expect(e2sPageJs).not.toContain('@vue-static-template/core/reactivity')
      expect(e2sPageJs).toContain('__child1?.update({ open: open })')
      expect(e2sPageJs).toContain('onUpdateOpen: (__v) => { open = __v; updateOpen() }')
      // Signal child wraps `open` into `__prop_open`, leaves shadowed `(open) =>` param untouched, keeps static `title` unboxed
      expect(dialogJs).toContain(
        'const __prop_open = ref(__props.open === undefined ? false : __props.open)',
      )
      expect(dialogJs).toContain('watch(() => __prop_open.value, (open) =>')
      expect(dialogJs).toContain('if (open) dialogEl.value?.showModal()')
      expect(dialogJs).toContain(
        '__prop_open.value = __next.open === undefined ? false : __next.open',
      )
      expect(dialogJs).toMatch(/import \{[^}]*\bref\b[^}]*\bwatch\b[^}]*\}/)

      // Signal Parent -> Signal Child + Erased Child
      const s2b = await runCompile({
        entryFile: '/src/pages/signal-to-both.vue',
        resolver,
        format: false,
      })
      const s2bPageJs = getScript(s2b, 'assets/js/pages/index.js')
      const meterJs = getScript(s2b, 'assets/js/components/erased-meter.js')
      expect(parseScriptAst(s2bPageJs).error).toBeNull()
      expect(parseScriptAst(meterJs).error).toBeNull()
      expect(s2bPageJs).toContain(
        "watch(() => unref(open), (__v) => { __child1?.update({ open: __v }) }, { flush: 'sync' })",
      )
      expect(s2bPageJs).toContain(
        "watch(() => unref(score), (__v) => { __child2?.update({ value: __v }) }, { flush: 'sync' })",
      )
      expect(meterJs).not.toContain('@vue-static-template/core/reactivity')
      expect(meterJs).toContain('update(__next)')
    }
  })

  it('handles aliased props, object .value props, template v-if/v-for/v-show, script-only props, slots, and 3-level forwarding', async () => {
    const resolver = createMemoryResolver({
      '/src/components/OptionView.vue': `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
const {
  modelValue: val = '',
  option = { value: 'none', label: 'None' },
  items = [],
  visible = false,
} = defineProps<{
  modelValue?: string
  option?: { value: string; label: string }
  items?: string[]
  visible?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()
const seen: string[] = []
watch(() => option.value, (next) => {
  seen.push(next)
})
function echo() {
  emit('update:modelValue', val + ':' + option.value)
}
</script>
<template>
  <section v-show="visible">
    <p>{{ option.value }} / {{ val }}</p>
    <div v-if="visible">Shown</div>
    <ul><li v-for="item in items">{{ item }}</li></ul>
    <button type="button" @click="echo">Echo</button>
  </section>
</template>`,
      '/src/components/ScriptOnlyToggle.vue': `<script setup lang="ts">
const { active = false } = defineProps<{ active?: boolean }>()
const emit = defineEmits<{ 'update:active': [v: boolean] }>()
function flip() {
  emit('update:active', !active)
}
</script>
<template><button type="button" @click="flip">Toggle</button></template>`,
      '/src/components/MiddleWrap.vue': `<script setup lang="ts">
import ScriptOnlyToggle from './ScriptOnlyToggle.vue'
const { active = false } = defineProps<{ active?: boolean }>()
const emit = defineEmits<{ 'update:active': [v: boolean] }>()
function forward(next: boolean) {
  emit('update:active', next)
}
</script>
<template><div class="wrap"><ScriptOnlyToggle :active="active" @update:active="forward" /></div></template>`,
      '/src/components/SlotCard.vue': `<template><article><slot /></article></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import OptionView from '../components/OptionView.vue'
import MiddleWrap from '../components/MiddleWrap.vue'
import SlotCard from '../components/SlotCard.vue'
const text = ref('hi')
const opt = ref({ value: 'a', label: 'A' })
const list = ref(['x'])
const open = ref(true)
function pushItem() {
  list.value.push('y')
}
</script>
<template>
  <main>
    <OptionView v-model="text" :option="opt" :items="list" :visible="open" />
    <SlotCard>
      <MiddleWrap v-model:active="open" />
    </SlotCard>
    <button type="button" @click="pushItem">Push</button>
  </main>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      expect(res.html).toContain('<li>x</li>')
      expect(res.html).toContain('<div>Shown</div>')

      const optJs = getScript(res, 'assets/js/components/option-view.js')
      const toggleJs = getScript(res, 'assets/js/components/script-only-toggle.js')
      const midJs = getScript(res, 'assets/js/components/middle-wrap.js')
      const pageJs = getScript(res, 'assets/js/pages/index.js')

      for (const code of [optJs, toggleJs, midJs, pageJs]) {
        expect(parseScriptAst(code).error).toBeNull()
      }

      // Object prop `.value` must rewrite to `__prop_option.value.value`
      expect(optJs).toContain('watch(() => __prop_option.value.value,')
      expect(optJs).toContain('__prop_val.value')
      expect(optJs).toContain('if ("modelValue" in __next)')
      // Script-only prop updates local variable inside update(__next) without requiring a DOM updateFn
      expect(toggleJs).toContain('if ("active" in __next)')
      expect(toggleJs).toContain('active = __v')
      // 3-level forwarding keeps MiddleWrap in 0 B erased mode and pushes update down
      expect(midJs).not.toContain('@vue-static-template/core/reactivity')
      expect(midJs).toContain('__child1?.update({ active: active })')
      expect(midJs).toContain('if ("active" in __next)')
      // Slotted MiddleWrap is synced from Signal Page
      expect(pageJs).toContain(
        "watch(() => unref(open), (__v) => { __child2?.update({ active: __v }) }, { flush: 'sync' })",
      )
    }
  })
})
