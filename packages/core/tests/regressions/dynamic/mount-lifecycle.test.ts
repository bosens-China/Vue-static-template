import { describe, expect, it, vi } from 'vitest'
import { MiniDocument } from '../../reliability/dom-harness.js'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'

const PAGE = '/src/pages/index.vue'
const COUNTER = '/src/pages/Counter.vue'

const COUNTER_SOURCE = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { label } = defineProps<{ label: string }>()
const n = ref(0)
function inc() { n.value++ }
</script><template><button class="c" @click="inc">{{ label }}{{ n }}</button></template>`

function texts(doc: MiniDocument, selector: string): string[] {
  return Array.from(doc.querySelectorAll(selector), (el) => el.textContent.trim())
}

function nestedPage(body: string): string {
  return `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Counter from './Counter.vue'
const outer = ref(true)
const inner = ref(true)
const label = ref('a')
function rename() { label.value += 'x' }
function toggle() { inner.value = !inner.value }
</script><template><div><button class="rename" @click="rename">r</button><button class="toggle" @click="toggle">t</button><section v-if="outer">${body}</section></div></template>`
}

describe('stateful children inside nested v-if', () => {
  it.each([
    ['component branch', '<Counter v-if="inner" :label="label" /><i v-else>off</i>'],
    ['element branch', '<p v-if="inner"><Counter :label="label" /></p><i v-else>off</i>'],
    [
      'template branch',
      '<template v-if="inner"><b>{{ label }}</b><Counter :label="label" /></template><i v-else>off</i>',
    ],
    ['branch after a sibling', '<h2>t</h2><Counter v-if="inner" :label="label" /><h3>e</h3>'],
  ])('keeps child state when only props change (%s)', async (_label, body) => {
    const { doc } = await mountCompiledPage({ [PAGE]: nestedPage(body), [COUNTER]: COUNTER_SOURCE })
    const child = doc.querySelector('.c')!
    child.click()
    expect(texts(doc, '.c')).toEqual(['a1'])
    doc.querySelector('.rename')!.click()
    expect(texts(doc, '.c')).toEqual(['ax1'])
    expect(doc.querySelector('.c') === child).toBe(true)

    doc.querySelector('.toggle')!.click()
    expect(texts(doc, '.c')).toEqual([])
    doc.querySelector('.rename')!.click()
    doc.querySelector('.toggle')!.click()
    expect(texts(doc, '.c')).toEqual(['axx0'])
    doc.querySelector('.c')!.click()
    doc.querySelector('.rename')!.click()
    expect(texts(doc, '.c')).toEqual(['axxx1'])
  })
})

describe('mounted child contracts', () => {
  it('keeps child effects alive when a parent watcher mounts it and fires again', async () => {
    const { doc } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import Counter from './Counter.vue'
const tick = ref(0)
const show = ref(false)
function next() { tick.value++ }
watch(tick, () => { show.value = true }, { flush: 'sync' })
</script><template><div><button class="next" @click="next">n</button><p v-if="show"><Counter label="a" /></p></div></template>`,
      [COUNTER]: `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const { label } = defineProps<{ label: string }>()
const n = ref(0)
const seen = ref(0)
watch(n, (v) => { seen.value = v }, { flush: 'sync' })
function inc() { n.value++ }
</script><template><button class="c" @click="inc">{{ label }}{{ seen }}</button></template>`,
    })
    doc.querySelector('.next')!.click()
    doc.querySelector('.c')!.click()
    expect(texts(doc, '.c')).toEqual(['a1'])
    doc.querySelector('.next')!.click()
    doc.querySelector('.c')!.click()
    expect(texts(doc, '.c')).toEqual(['a2'])
  })

  it('routes declared props out of a dynamic v-bind object', async () => {
    const { doc } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Counter from './Counter.vue'
const items = ref([{ id: 1, attrs: { label: 'a', title: 't' } }])
function rename() { items.value[0]!.attrs = { label: 'b', title: 'u' } }
</script><template><div><button class="rename" @click="rename">r</button><p><Counter v-for="it in items" :key="it.id" v-bind="it.attrs" /></p></div></template>`,
      [COUNTER]: COUNTER_SOURCE,
    })
    doc.querySelector('.c')!.click()
    doc.querySelector('.rename')!.click()
    const child = doc.querySelector('.c')!
    expect(child.textContent).toBe('b1')
    expect(child.getAttribute('title')).toBe('u')
    expect(child.getAttribute('label')).toBeNull()
  })
})

describe('dynamic blocks inside <svg>', () => {
  const rows =
    'const pts = ref([{ id: 1, x: 1 }])\nfunction add() { pts.value.push({ id: 2, x: 2 }) }'

  it.each([
    ['keyed', '<svg><circle v-for="p in pts" :key="p.id" :cx="p.x" /></svg>', 'circle'],
    ['unkeyed', '<svg><circle v-for="p in pts" :cx="p.x" /></svg>', 'circle'],
    [
      'keyed group',
      '<svg><g v-for="p in pts" :key="p.id"><a><text>{{ p.x }}</text></a></g></svg>',
      'a',
    ],
    ['v-if', '<svg><g v-if="pts.length > 1"><circle r="1" /></g></svg>', 'circle'],
  ])('creates added nodes in the SVG namespace (%s)', async (_label, svg, tag) => {
    const spy = vi.spyOn(MiniDocument.prototype, 'createElementNS')
    try {
      const { doc, html } = await mountCompiledPage({
        [PAGE]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
${rows}
</script><template><div><button @click="add">+</button>${svg}</div></template>`,
      })
      const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(html)![1]!
      expect(inner).not.toMatch(/<(?:span|div)\b/)
      doc.querySelector('button')!.click()
      expect(spy.mock.calls).toContainEqual(['http://www.w3.org/2000/svg', tag])
    } finally {
      spy.mockRestore()
    }
  })

  it('parses mounted component roots inside an <svg> wrapper', async () => {
    const { pageResult } = await mountCompiledPage({
      [PAGE]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import Dot from './Dot.vue'
${rows}
</script><template><div><button @click="add">+</button><svg><Dot v-for="p in pts" :key="p.id" /></svg></div></template>`,
      '/src/pages/Dot.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const r = ref(1)
function grow() { r.value++ }
</script><template><circle :r="r" @click="grow" /></template>`,
    })
    const dot = pageResult.scripts.find((s) => s.code.includes('function mountDot'))!
    expect(dot.code).toContain('innerHTML = "<svg><circle')
    expect(dot.code).toContain('.content.firstElementChild.firstElementChild.cloneNode(true)')
  })
})
