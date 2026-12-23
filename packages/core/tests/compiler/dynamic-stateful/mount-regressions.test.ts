import { describe, expect, it } from 'vitest'
import { compilePage } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument } from '../../reliability/dom-harness.js'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'

const entryFile = '/src/pages/index.vue'
const child = '/src/pages/Card.vue'

function fixture(tag: string) {
  return {
    [entryFile]: `<script setup lang="ts">
import Card from "./Card.vue"
import { ref } from 'vite-plugin-vue-static'
const items = ref([{name:"a",id:"row1"}])
const visible = ref(true)
function rename(){ items.value[0].name="renamed" }
function add(){ items.value.push({name:"b",id:"row"+(items.value.length+1)}) }
function toggle(){ visible.value = !visible.value }
</script><template><main>
<button class="add" @click="add">+</button>
<button class="rename" @click="rename">rename</button>
<button class="toggle" @click="toggle">toggle</button>
${tag}
</main></template>`,
    [child]: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const {user} = defineProps<{user:{name:string}}>()
const n = ref(1)
function inc(){ n.value++ }
</script><template><button class="card" style="color:red" @click="inc"><span>{{ user.name }}</span><b>{{ n }}</b></button></template>`,
  }
}

describe('dynamic child templates', () => {
  it('patches a nested prop mutation without recreating a keyed child', async () => {
    const { doc } = await mountCompiledPage(
      fixture('<Card v-for="item in items" :key="item.id" :user="item" :id="item.id" />'),
    )
    const card = doc.querySelector('.card')!
    card.click()
    doc.querySelector('.rename')!.click()
    expect(doc.querySelector('.card') === card).toBe(true)
    expect(doc.querySelector('.card span')!.textContent).toBe('renamed')
    expect(doc.querySelector('.card b')!.textContent).toBe('2')
    doc.querySelector('.add')!.click()
    doc.querySelector('.add')!.click()
    expect(Array.from(doc.querySelectorAll('.card'), (node) => node.getAttribute('id'))).toEqual([
      'row1',
      'row2',
      'row3',
    ])
  })

  it('merges attributes in initial HTML and cloned rows', async () => {
    const { html, doc } = await mountCompiledPage(
      fixture(
        '<Card v-for="item in items" :user="item" disabled class="outer" style="opacity:0.5" :class="item.name" />',
      ),
    )
    function check(d: MiniDocument, index: number, name: string) {
      const el = d.querySelectorAll('.card')[index]!
      expect(el?.getAttribute('class')?.split(' ')).toEqual(
        expect.arrayContaining(['card', 'outer', name]),
      )
      expect(el.hasAttribute('disabled')).toBe(true)
      expect(el.getAttribute('style')).toMatch(/color:\s*red/)
      expect(el.getAttribute('style')).toMatch(/opacity:\s*0.5/)
    }
    check(new MiniDocument(html), 0, 'a')
    check(doc, 0, 'a')
    doc.querySelector('.add')!.click()
    check(doc, 1, 'b')
    doc.querySelector('.rename')!.click()
    check(doc, 0, 'renamed')
  })

  it('preserves static attributes across v-if remounts and updates nested props', async () => {
    const { html, doc } = await mountCompiledPage(
      fixture('<Card v-if="visible" :user="items[0]" disabled class="outer" />'),
    )
    expect(new MiniDocument(html).querySelector('.outer')?.hasAttribute('disabled')).toBe(true)
    doc.querySelector('.toggle')!.click()
    doc.querySelector('.toggle')!.click()
    expect(doc.querySelector('.outer')?.hasAttribute('disabled')).toBe(true)
    doc.querySelector('.rename')!.click()
    expect(doc.querySelector('.card span')!.textContent).toBe('renamed')
  })

  it('keeps inherited class and style when the child updates its own bindings', async () => {
    const files = fixture(
      '<Card v-if="visible" :user="items[0]" class="outer" style="opacity:0.5" />',
    )
    files[child] = files[child].replace(
      '<button class="card"',
      `<button class="card" :class="{ active: n > 1 }" :style="{ zIndex: n }"`,
    )
    const { doc } = await mountCompiledPage(files)
    const button = doc.querySelector('.card')!
    button.click()
    expect(button.getAttribute('class')?.split(' ')).toEqual(
      expect.arrayContaining(['card', 'active', 'outer']),
    )
    expect(button.getAttribute('style')).toMatch(/opacity:\s*0.5/)
  })

  it('keeps separate inherited attributes for two mounts of the same component', async () => {
    const { doc } = await mountCompiledPage(
      fixture(`
      <Card v-if="visible" :user="items[0]" class="left" disabled />
      <Card v-if="visible" :user="items[0]" class="right" />
    `),
    )
    doc.querySelector('.toggle')!.click()
    doc.querySelector('.toggle')!.click()
    expect(doc.querySelector('.left')?.hasAttribute('disabled')).toBe(true)
    expect(doc.querySelector('.right')?.hasAttribute('disabled')).toBe(false)
  })

  it('shares one child module between mounts that differ only in static attributes', async () => {
    const files = fixture(`
      <Card v-if="visible" :user="items[0]" class="left" style="opacity:0.5" id="l" disabled />
      <p v-if="visible"><Card :user="items[0]" class="right" data-side="r" /></p>
      <Card v-for="item in items" :key="item.id" :user="item" class="row" />
    `)
    files[child] += '<style scoped>.left { color: blue } .card { margin: 0 }</style>'
    files[entryFile] += '<style scoped>.right { color: green }</style>'
    const { doc, pageResult, html } = await mountCompiledPage(files)
    const cards = pageResult.scripts.filter((s) => s.code.includes('function mountCard'))
    expect(cards.map((s) => s.fileName)).toEqual(['assets/js/components/card-mount.js'])
    expect(cards[0]!.code).toContain("import { initCard } from './card.js'")
    expect(cards[0]!.code).not.toContain('function initCard')
    const initScripts = pageResult.scripts.filter((s) => s.code.includes('function initCard'))
    expect(initScripts.map((s) => s.fileName)).toEqual(['assets/js/components/card.js'])

    const attrs = (d: MiniDocument) =>
      d
        .querySelectorAll('.card')
        .map((el) =>
          ['class', 'style', 'id', 'disabled', 'data-side', 'data-v-card', 'data-v-index'].map(
            (name) => el.getAttribute(name),
          ),
        )
    const initial = attrs(new MiniDocument(html))
    expect(initial.map((row) => row[0])).toEqual(['card left', 'card right', 'card row'])
    expect(attrs(doc)).toEqual(initial)
    doc.querySelector('.toggle')!.click()
    doc.querySelector('.toggle')!.click()
    expect(attrs(doc)).toEqual(initial)
    doc.querySelector('.add')!.click()
    expect(attrs(doc).at(-1)).toEqual(initial.at(-1))
  })

  it('sets site attributes before the child initializes', async () => {
    const files = fixture('<Card v-if="visible" :user="items[0]" class="outer" />')
    files[child] = files[child]
      .replace('{ ref }', '{ ref, useTemplateRef, watchEffect }')
      .replace(
        'const n =',
        "const el = useTemplateRef('el')\nwatchEffect(() => { log.push(el.value?.getAttribute('class')) }, { flush: 'sync' })\nconst n =",
      )
      .replace('<button', '<button ref="el"')
    const log: unknown[] = []
    const { doc } = await mountCompiledPage(files, entryFile, { log })
    doc.querySelector('.toggle')!.click()
    log.length = 0
    doc.querySelector('.toggle')!.click()
    expect(log.filter(Boolean)).toEqual(['card outer'])
  })

  it.each([false, true])('rejects cloned useId values (nested = %s)', async (nested) => {
    const files: Record<string, string> = fixture(
      '<Card v-for="item in items" :key="item.id" :user="item" />',
    )
    const field = `<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'
const id = useId()
</script><template><input :id="id" /></template>`
    if (nested) {
      files['/src/pages/Field.vue'] = field
      files[child] = files[child]!.replace(
        'const n',
        'import Field from "./Field.vue"\nconst n',
      ).replace('<span>', '<Field/><span>')
    } else {
      files[child] = files[child]!.replace('{ ref }', '{ ref, useId }')
        .replace('const n', 'const id = useId()\nconst n')
        .replace('<span>', '<span :id="id">')
    }
    await expect(
      compilePage({ entryFile, resolver: createMemoryResolver(files) }),
    ).rejects.toMatchObject({
      diagnostic: {
        code: 'NO_COMPONENT_IN_DYNAMIC_BLOCK',
        message: expect.stringContaining('useId()'),
        hint: expect.stringContaining('row.id'),
      },
    })
  })

  it('shares a single init<Comp> module across static and dynamic-mount usages without duplicating its body', async () => {
    const files = fixture(`
      <Card :user="items[0]" class="static-card" />
      <Card v-if="visible" :user="items[0]" class="dyn-card" />
      <Card v-for="item in items" :key="item.id" :user="item" class="row-card" />
    `)
    const { doc, pageResult } = await mountCompiledPage(files)

    const initChunks = pageResult.scripts.filter((s) => s.code.includes('export function initCard'))
    const mountChunks = pageResult.scripts.filter((s) =>
      s.code.includes('export function mountCard'),
    )
    expect(initChunks.map((s) => s.fileName)).toEqual(['assets/js/components/card.js'])
    expect(mountChunks.map((s) => s.fileName)).toEqual(['assets/js/components/card-mount.js'])
    expect(mountChunks[0]!.code).toContain("import { initCard } from './card.js'")
    expect(mountChunks[0]!.code).not.toContain('function initCard')

    // All three instances (static, v-if dynamic, v-for dynamic) work independently at runtime
    const buttons = doc.querySelectorAll('.card')
    expect(buttons).toHaveLength(3)
    buttons[0]!.click()
    buttons[1]!.click()
    buttons[1]!.click()
    expect(buttons.map((b) => b.querySelector('b')!.textContent)).toEqual(['2', '3', '1'])

    doc.querySelector('.rename')!.click()
    expect(buttons.map((b) => b.querySelector('span')!.textContent)).toEqual([
      'renamed',
      'renamed',
      'renamed',
    ])
  })
})
