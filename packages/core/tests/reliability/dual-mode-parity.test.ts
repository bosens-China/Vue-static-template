import { describe, expect, it } from 'vitest'
import {
  assertDualModeParity,
  forceSignalSfc,
  mountCompiledPage,
  snapshotDom,
} from './helpers/compile-runner.js'
import type { MiniDocument } from './dom-harness.js'

interface ParityCase {
  name: string
  expectErasedInAuto?: boolean
  sfc: string
  verify: (doc: MiniDocument) => void | Promise<void>
}

const PARITY_CASES: ParityCase[] = [
  {
    name: '01. primitive ref counter + click event',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const count = ref(0)
function inc() { count.value++ }
</script><template><button class="b" @click="inc">{{ count }}</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.b')!.textContent).toBe('0')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.b')!.textContent).toBe('1')
    },
  },
  {
    name: '02. chained computed values',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const n = ref(3)
const dbl = computed(() => n.value * 2)
const msg = computed(() => 'v=' + (dbl.value + 1))
function add() { n.value += 2 }
</script><template><p class="m">{{ msg }}</p><button class="b" @click="add">+</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.m')!.textContent).toBe('v=7')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.m')!.textContent).toBe('v=11')
    },
  },
  {
    name: '03. conditional computed branch short-circuit',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const useA = ref(true)
const a = ref('A1')
const b = ref('B1')
const active = computed(() => (useA.value ? a.value : b.value))
function step() { useA.value = false; b.value = 'B2' }
</script><template><span class="out">{{ active }}</span><button class="b" @click="step">s</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.out')!.textContent).toBe('A1')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.out')!.textContent).toBe('B2')
    },
  },
  {
    name: '04. v-show + dynamic :class & :style preservation',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const open = ref(false)
const tone = ref('red')
function act() { tone.value = 'blue'; open.value = true }
</script><template><div class="box" v-show="open" :class="{ on: open }" :style="{ color: tone }">x</div><button class="b" @click="act">g</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.box')!.style.display).toBe('none')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.box')!.style.display).toBe('')
      expect(doc.querySelector('.box')!.getAttribute('class')).toContain('on')
      expect(doc.querySelector('.box')!.getAttribute('style')).toContain('color: blue')
    },
  },
  {
    name: '05. boolean & nullable attribute toggling',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const locked = ref(false)
const tip = ref<string | null>('hi')
function flip() { locked.value = true; tip.value = null }
</script><template><button class="t" :disabled="locked" :data-tip="tip">ok</button><button class="b" @click="flip">f</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.t')!.hasAttribute('disabled')).toBe(false)
      expect(doc.querySelector('.t')!.getAttribute('data-tip')).toBe('hi')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.t')!.hasAttribute('disabled')).toBe(true)
      expect(doc.querySelector('.t')!.hasAttribute('data-tip')).toBe(false)
    },
  },
  {
    name: '06. dynamic v-bind object key addition & removal',
    sfc: `<script setup lang="ts">
const attrs = ref<Record<string, string>>({ 'data-a': '1', 'data-b': '2' })
function swap() { attrs.value = { 'data-a': '9', 'data-c': '3' } }
</script><template><div class="card" v-bind="attrs">c</div><button class="b" @click="swap">s</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.card')!.getAttribute('data-b')).toBe('2')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.card')!.getAttribute('data-a')).toBe('9')
      expect(doc.querySelector('.card')!.hasAttribute('data-b')).toBe(false)
      expect(doc.querySelector('.card')!.getAttribute('data-c')).toBe('3')
    },
  },
  {
    name: '07. dynamic v-html update',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const html = ref('<b>one</b>')
function next() { html.value = '<i>two</i>' }
</script><template><div class="h" v-html="html"></div><button class="b" @click="next">n</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.h')!.innerHTML).toBe('<b>one</b>')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.h')!.innerHTML).toBe('<i>two</i>')
    },
  },
  {
    name: '08. text v-model with .trim and .number modifiers',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const name = ref('init')
const qty = ref(1)
</script><template><input class="in-name" v-model.trim="name" /><input class="in-qty" v-model.number="qty" /><p class="out">{{ name }}:{{ qty + 1 }}</p></template>`,
    verify: (doc) => {
      doc.querySelector('.in-name')!.typeInput('  Alice  ')
      doc.querySelector('.in-qty')!.typeInput('9')
      expect(doc.querySelector('.out')!.textContent).toBe('Alice:10')
    },
  },
  {
    name: '09. checkbox, radio, and select v-model',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const ok = ref(false)
const pick = ref('a')
const tier = ref('free')
</script><template>
  <input class="chk" type="checkbox" v-model="ok" />
  <input class="r1" type="radio" value="a" v-model="pick" />
  <input class="r2" type="radio" value="b" v-model="pick" />
  <select class="sel" v-model="tier"><option value="free">F</option><option value="pro">P</option></select>
  <p class="out">{{ ok }}|{{ pick }}|{{ tier }}</p>
</template>`,
    verify: (doc) => {
      doc.querySelector('.chk')!.click()
      doc.querySelector('.r2')!.click()
      const sel = doc.querySelector('.sel')!
      sel.value = 'pro'
      sel.dispatchEvent('change')
      expect(doc.querySelector('.out')!.textContent).toBe('true|b|pro')
    },
  },
  {
    name: '10. dynamic v-if / v-else-if / v-else branch switching',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const step = ref(0)
function next() { step.value = (step.value + 1) % 3 }
</script><template><p v-if="step === 0">zero</p><p v-else-if="step === 1">one</p><p v-else>two</p><button class="b" @click="next">n</button></template>`,
    verify: (doc) => {
      expect(doc.body.textContent).toContain('zero')
      doc.querySelector('.b')!.click()
      expect(doc.body.textContent).toContain('one')
      doc.querySelector('.b')!.click()
      expect(doc.body.textContent).toContain('two')
    },
  },
  {
    name: '11. dynamic v-if inner update without branch rebuild',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const open = ref(true)
const count = ref(1)
function inc() { count.value++ }
</script><template><div v-if="open"><span class="c">{{ count }}</span></div><button class="b" @click="inc">+</button></template>`,
    verify: (doc) => {
      const spanBefore = doc.querySelector('.c')!
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.c')).toBe(spanBefore)
      expect(spanBefore.textContent).toBe('2')
    },
  },
  {
    name: '12. unkeyed dynamic v-for over reactive count',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const total = ref(2)
function grow() { total.value = 4 }
</script><template><ul><li v-for="n in total">{{ n }}</li></ul><button class="b" @click="grow">g</button></template>`,
    verify: (doc) => {
      expect(doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['1', '2'])
      doc.querySelector('.b')!.click()
      expect(doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['1', '2', '3', '4'])
    },
  },
  {
    name: '13. keyed dynamic v-for add, patch, reorder, and delete',
    sfc: `<script setup lang="ts">
const rows = ref([{ id: 'a', v: 1 }, { id: 'b', v: 2 }])
function step() { rows.value = [{ id: 'b', v: 20 }, { id: 'c', v: 30 }] }
</script><template><ul><li v-for="r in rows" :key="r.id">{{ r.id }}:{{ r.v }}</li></ul><button class="b" @click="step">s</button></template>`,
    verify: (doc) => {
      expect(doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['a:1', 'b:2'])
      doc.querySelector('.b')!.click()
      expect(doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['b:20', 'c:30'])
    },
  },
  {
    name: '14. nested v-for inside dynamic v-if',
    sfc: `<script setup lang="ts">
const show = ref(true)
const groups = ref([['x', 'y'], ['z']])
function add() { groups.value[1]!.push('w') }
</script><template><div v-if="show"><p v-for="g in groups"><b v-for="t in g">{{ t }}</b></p></div><button class="b" @click="add">+</button></template>`,
    verify: (doc) => {
      expect(doc.querySelectorAll('b').map((n) => n.textContent)).toEqual(['x', 'y', 'z'])
      doc.querySelector('.b')!.click()
      expect(doc.querySelectorAll('b').map((n) => n.textContent)).toEqual(['x', 'y', 'z', 'w'])
    },
  },
  {
    name: '15. HTML5 <template> anchor replacement inside <tbody>',
    sfc: `<script setup lang="ts">
const rows = ref(['R1'])
function next() { rows.value = ['R2', 'R3'] }
</script><template><table><tbody><tr><td>Head</td></tr><tr v-for="r in rows" :key="r"><td>{{ r }}</td></tr><tr><td>Tail</td></tr></tbody></table><button class="b" @click="next">n</button></template>`,
    verify: (doc) => {
      expect(doc.querySelectorAll('td').map((n) => n.textContent)).toEqual(['Head', 'R1', 'Tail'])
      doc.querySelector('.b')!.click()
      expect(doc.querySelectorAll('td').map((n) => n.textContent)).toEqual([
        'Head',
        'R2',
        'R3',
        'Tail',
      ])
    },
  },
  {
    name: '16. top-level ref mutation between declaration and mount (Item 05)',
    sfc: `<script setup lang="ts">
const count = ref(1)
count.value = 5
const items = ref([1, 2])
items.value = [1, 2, 3]
</script><template><p class="c">{{ count }}</p><ul><li v-for="x in items">{{ x }}</li></ul></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.c')!.textContent).toBe('5')
      expect(doc.querySelectorAll('li').map((l) => l.textContent)).toEqual(['1', '2', '3'])
    },
  },
  {
    name: '17. early-return expression write inside if condition (Item 03)',
    sfc: `<script setup lang="ts">
const count = ref(0)
const status = ref('idle')
function hit() {
  if (++count.value >= 1) return
  status.value = 'unreachable'
}
</script><template><p class="o">{{ count }}:{{ status }}</p><button class="b" @click="hit">h</button></template>`,
    verify: (doc) => {
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.o')!.textContent).toBe('1:idle')
    },
  },
  {
    name: '18. ref write passed as expression argument to function',
    sfc: `<script setup lang="ts">
const n = ref(1)
const seen = ref(0)
function record(v: number) { seen.value = v }
function go() { record(++n.value) }
</script><template><p class="o">{{ n }}:{{ seen }}</p><button class="b" @click="go">g</button></template>`,
    verify: (doc) => {
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.o')!.textContent).toBe('2:2')
    },
  },
  {
    name: '19. escaped ref alias & ref argument helper',
    sfc: `<script setup lang="ts">
import { type Ref, ref } from 'vite-plugin-vue-static'
const count = ref(10)
const alias = count
function bumpRef(r: Ref<number>) { r.value += 5 }
function act() { alias.value += 2; bumpRef(count) }
</script><template><p class="o">{{ count }}</p><button class="b" @click="act">a</button></template>`,
    verify: (doc) => {
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.o')!.textContent).toBe('17')
    },
  },
  {
    name: '20. computed calling local helper reading ref',
    sfc: `<script setup lang="ts">
const base = ref(4)
function readBase() { return base.value + 1 }
const derived = computed(() => readBase() * 3)
function inc() { base.value = 9 }
</script><template><p class="o">{{ derived }}</p><button class="b" @click="inc">i</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.o')!.textContent).toBe('15')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.o')!.textContent).toBe('30')
    },
  },
  {
    name: '21. deep object & array in-place mutation',
    sfc: `<script setup lang="ts">
const state = ref({ user: { name: 'Ada' }, tags: ['ts'] })
function edit() { state.value.user.name = 'Grace'; state.value.tags.push('vue') }
</script><template><p class="o">{{ state.user.name }}:{{ state.tags.join(',') }}</p><button class="b" @click="edit">e</button></template>`,
    verify: (doc) => {
      expect(doc.querySelector('.o')!.textContent).toBe('Ada:ts')
      doc.querySelector('.b')!.click()
      expect(doc.querySelector('.o')!.textContent).toBe('Grace:ts,vue')
    },
  },
  {
    name: '22. async microtask ref update',
    expectErasedInAuto: true,
    sfc: `<script setup lang="ts">
const msg = ref('pending')
function load() { Promise.resolve('done').then((v) => { msg.value = v }) }
</script><template><p class="o">{{ msg }}</p><button class="b" @click="load">l</button></template>`,
    verify: async (doc) => {
      doc.querySelector('.b')!.click()
      await Promise.resolve()
      expect(doc.querySelector('.o')!.textContent).toBe('done')
    },
  },
]

describe('Item 01: 23 Dual-Mode DOM Behavior Parity Cases (auto vs forced-signal)', () => {
  for (const tc of PARITY_CASES) {
    it(tc.name, async () => {
      const { autoApp, signalApp } = await assertDualModeParity(tc.sfc, (doc) => tc.verify(doc))
      expect(signalApp.npmImports).toContain('@vue-static-template/core/reactivity')
      if (tc.expectErasedInAuto) {
        expect(autoApp.npmImports).not.toContain('@vue-static-template/core/reactivity')
      } else {
        expect(autoApp.npmImports).toContain('@vue-static-template/core/reactivity')
      }
    })
  }

  it('23. multi-component parent <-> child reactive props & v-model:open parity', async () => {
    const childSfc = `<script setup lang="ts">
const { open = false, step = 1 } = defineProps<{ open?: boolean; step?: number }>()
const emit = defineEmits<{ 'update:open': [v: boolean] }>()
function flip() { emit('update:open', !open) }
</script><template><div class="child"><span class="st">{{ open }}:{{ step }}</span><button class="cf" @click="flip">flip</button></div></template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ToggleCard from '../components/ToggleCard.vue'
const open = ref(false)
const step = ref(2)
function more() { step.value += 3 }
</script><template><main><ToggleCard v-model:open="open" :step="step" /><p class="po">{{ open }}</p><button class="pm" @click="more">+</button></main></template>`

    const autoPage = await mountCompiledPage({
      '/src/components/ToggleCard.vue': childSfc,
      '/src/pages/index.vue': pageSfc,
    })
    const signalPage = await mountCompiledPage({
      '/src/components/ToggleCard.vue': forceSignalSfc(childSfc),
      '/src/pages/index.vue': forceSignalSfc(pageSfc),
    })

    expect(autoPage.npmImports).toEqual([])
    expect(signalPage.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    expect(snapshotDom(autoPage.doc.body)).toEqual(snapshotDom(signalPage.doc.body))

    for (const app of [autoPage, signalPage]) {
      app.doc.querySelector('.cf')!.click()
      app.doc.querySelector('.pm')!.click()
      expect(app.doc.querySelector('.st')!.textContent).toBe('true:5')
      expect(app.doc.querySelector('.po')!.textContent).toBe('true')
    }
    expect(snapshotDom(autoPage.doc.body)).toEqual(snapshotDom(signalPage.doc.body))
  })
})
