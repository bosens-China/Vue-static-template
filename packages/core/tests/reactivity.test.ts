import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc, type StaticDataResolver } from '../src/index.js'

function createMemoryResolver(files: Record<string, string>): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('.')) return null
      const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(importer), specifier),
      )
      return resolved in files ? resolved : null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      if (filePath.endsWith('.json') && filePath in files) {
        return { default: JSON.parse(files[filePath]!) as unknown }
      }
      throw new Error(`Missing static data: ${filePath}`)
    },
  }
}

describe('Lightweight reactivity & vanilla JS codegen', () => {
  it('compiles ref, computed, v-show, v-model, useTemplateRef, @click modifiers cleanly', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const count = ref(1)
const double = computed(() => count.value * 2)
const visible = ref(true)
const phone = ref('')
const boxEl = useTemplateRef('box')

function handleAdd() {
  count.value++
}

function handleToggle(step: number, e: Event) {
  visible.value = !visible.value
  count.value += step
  if (boxEl.value) {
    boxEl.value.dataset.seen = '1'
  }
}
</script>
<template>
  <div ref="box" v-show="visible">
    <p>{{ count }}</p>
    <span>{{ double }}</span>
  </div>
  <input v-model="phone" type="text" />
  <button @click.prevent.stop="handleAdd">Add</button>
  <button @click.once="handleToggle(2, $event)">Toggle</button>
</template>`,
      '/src/Interactive.vue',
    )

    expect(res.hasInteraction).toBe(true)
    expect(res.html).toContain('data-ref="box"')
    expect(res.js).toContain('let count = 1')
    expect(res.js).toContain('const getDouble = () => count * 2')
    expect(res.js).toMatch(
      /const boxEl = document\.querySelector\((?:'\[data-ref="box"\]'|"\[data-ref=\\"box\\"\]")\)/,
    )
    // Must not declare boxEl twice
    expect(res.js.match(/const boxEl =/g)).toHaveLength(1)
    expect(res.js).not.toContain('count.value')
    expect(res.js).not.toContain('visible.value')
    expect(res.js).not.toContain('boxEl.value')
    expect(res.js).toContain('updateCount()')
    expect(res.js).toContain('updateVisible()')
    expect(res.js).toContain('updatePhone()')
    expect(res.js).toMatch(/style\.display = \(?visible\)? \? '' : 'none'/)
    expect(res.js).toContain("addEventListener('input'")
    expect(res.js).toContain('event.preventDefault()')
    expect(res.js).toContain('event.stopPropagation()')
    expect(res.js).toContain('{ once: true }')
    expect(res.js).toContain('handleToggle(2, event)')
  })

  it('pre-renders statically known initial dynamic v-if and v-for into HTML and renders updates via DocumentFragment', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const loggedIn = ref(false)
const items = ref<string[]>(['苹果', '香蕉'])

function addItem() {
  items.value.push('橘子')
}
</script>
<template>
  <p v-if="loggedIn">欢迎回来</p>
  <p v-else>请先登录</p>
  <ul class="fruits">
    <li v-for="(item, index) in items">{{ index + 1 }}. {{ item }}</li>
  </ul>
  <button @click="addItem">添加</button>
</template>`,
      '/src/DynamicLists.vue',
    )

    // Initial HTML pre-renders the matched v-else branch and initial list items directly inside containers
    expect(res.html).not.toContain('欢迎回来')
    expect(res.html).toMatch(/<div data-if="dynamic-lists-if-1">\s*<p>请先登录<\/p>\s*<\/div>/)
    expect(res.html).toContain('data-list="dynamic-lists-list-1"')
    expect(res.html).toContain('<li>1. 苹果</li>')
    expect(res.html).toContain('<li>2. 香蕉</li>')

    // Generated JS renders both with DocumentFragment and updates on push (skipping redundant initial calls)
    expect(res.js).toContain('document.createDocumentFragment()')
    expect(res.js).toContain('renderIf1()')
    expect(res.js).toContain('renderList1()')
    expect(res.js).toMatch(/items\.push\(['"]橘子['"]\)/)
    expect(res.js).toContain('updateItems()')
    expect(res.js).not.toMatch(/\nupdateItems\(\)\n/)
    expect(res.js).not.toMatch(/\nupdateLoggedIn\(\)\n/)
  })

  it('preserves top-level browser statements (setInterval, fetch) without executing them in Node', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const ticks = ref(0)
setInterval(() => {
  ticks.value++
}, 1000)
fetch('/api/ping').then(() => {})
</script>
<template><div>{{ ticks }}</div></template>`,
      '/src/Ticker.vue',
    )

    expect(res.hasInteraction).toBe(true)
    expect(res.js).toContain('setInterval(')
    expect(res.js).toMatch(/fetch\(['"]\/api\/ping['"]\)/)
    expect(res.js).toContain('ticks++')
    expect(res.js).toContain('updateTicks()')
  })

  it('compiles reusable interactive child components with init<Name>, isolated instances, and vendor npm import rewriting', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
import { debounce } from 'lodash-es'

const { label = '点赞', start = 0 } = defineProps<{
  label?: string
  start?: number
}>()

const emit = defineEmits<{
  change: [value: number]
}>()

const count = ref(start)
const double = computed(() => count.value * 2)

const handleAdd = debounce(() => {
  count.value++
  emit('change', count.value)
}, 200)
</script>
<template>
  <div class="counter">
    <button @click="handleAdd">{{ label }}：{{ count }}（双倍 {{ double }}）</button>
  </div>
</template>
<style scoped>
.counter {
  display: inline-block;
}
</style>`,
      '/src/components/StaticBadge.vue': `<script setup lang="ts">
const { text } = defineProps<{ text: string }>()
</script>
<template><span class="badge">{{ text }}</span></template>`,
      '/src/App.vue': `<script setup lang="ts">
import Counter from './components/Counter.vue'
import StaticBadge from './components/StaticBadge.vue'
import dayjs from 'dayjs'

const total = ref(0)
const nowLabel = ref(dayjs().format('YYYY'))

function handleTotalChange(val: number) {
  total.value = val
}
</script>
<template>
  <main>
    <StaticBadge text="纯静态标签" />
    <p>{{ nowLabel }} - {{ total }}</p>
    <Counter label="点赞 A" :start="1" @change="handleTotalChange" />
    <Counter label="点赞 B" :start="10" @change="handleTotalChange" />
  </main>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/App.vue',
      resolver,
    })

    // HTML has isolated data-c instances and expanded static labels
    expect(result.html).toContain('data-c="counter-1"')
    expect(result.html).toContain('data-c="counter-2"')
    expect(result.html).toContain('点赞 A')
    expect(result.html).toContain('点赞 B')
    expect(result.html).toContain('纯静态标签')

    // Scripts: Layout A assets/js/pages/index.js + assets/js/components/counter.js ONLY
    const scriptNames = result.scripts.map((s) => s.fileName)
    expect(scriptNames).toEqual(['assets/js/pages/index.js', 'assets/js/components/counter.js'])

    // npmImports includes both lodash-es and dayjs
    expect(result.npmImports).toContain('lodash-es')
    expect(result.npmImports).toContain('dayjs')

    const counterJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/counter.js',
    )!.code
    expect(counterJs).toMatch(/import \{ debounce \} from ['"]\.\.\/vendor\/lodash-es\.js['"]/)
    expect(counterJs).toContain('export function initCounter(root, { start = 0, onChange } = {})')
    expect(counterJs).toContain('let count = start')
    expect(counterJs).toContain('const getDouble = () => count * 2')
    expect(counterJs).toContain('onChange?.(count)')

    const indexJs = result.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(indexJs).toMatch(/import dayjs from ['"]\.\.\/vendor\/dayjs\.js['"]/)
    expect(indexJs).toContain("import { initCounter } from '../components/counter.js'")
    expect(indexJs).toContain('initCounter(document.querySelector(\'[data-c="counter-1"]\'),')
    expect(indexJs).toContain('start: 1')
    expect(indexJs).toContain('onChange: handleTotalChange')
    expect(indexJs).toContain('initCounter(document.querySelector(\'[data-c="counter-2"]\'),')
    expect(indexJs).toContain('start: 10')
  })

  it('scopes auto-generated data-bind and data-ref selectors per component to avoid parent/child collisions', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
const count = ref(0)
function inc() {
  count.value++
}
</script>
<template>
  <div>
    <button @click="inc">子组件：{{ count }}</button>
  </div>
</template>`,
      '/src/App.vue': `<script setup lang="ts">
import Counter from './components/Counter.vue'
const note = ref('父组件文案')
function toggleNote() {
  note.value = '已更新'
}
</script>
<template>
  <Counter />
  <button @click="toggleNote">父按钮：{{ note }}</button>
</template>`,
    })

    const result = await compilePage({ entryFile: '/src/App.vue', resolver })
    const indexJs = result.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    const counterJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/counter.js',
    )!.code

    expect(result.html).toContain('data-ref="counter-button-1"')
    expect(result.html).toContain('data-bind="counter-t-1"')
    expect(result.html).toContain('data-ref="app-button-1"')
    expect(result.html).toContain('data-bind="app-t-1"')

    expect(counterJs).toContain('root.querySelector("[data-ref=\\"counter-button-1\\"]")')
    expect(counterJs).toContain('root.querySelector("[data-bind=\\"counter-t-1\\"]")')
    expect(indexJs).toContain('document.querySelector("[data-ref=\\"app-button-1\\"]")')
    expect(indexJs).toContain('document.querySelector("[data-bind=\\"app-t-1\\"]")')
  })

  it('parenthesizes folded static numbers/objects before member access and serializes missing static props as undefined', async () => {
    const resolver = createMemoryResolver({
      '/src/App.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
interface Item {
  id: number
  price: number
  note?: string
  meta: { tag: string }
}
const active = ref(1)
const items: Item[] = [
  { id: 1, price: 5, meta: { tag: 'a' } },
  { id: 2, price: -5, note: 'sale', meta: { tag: 'b' } },
]
function select(id: number) {
  active.value = id
}
</script>
<template>
  <ul>
    <li v-for="item in items" :key="item.id">
      <button @click="select(item.id)">
        {{ active === item.id ? item.price.toFixed(2) : (item.note ?? 'none') }}
      </button>
      <span>{{ active === item.id ? item.meta.hasOwnProperty('tag') : false }}</span>
    </li>
  </ul>
</template>`,
    })

    const result = await compilePage({ entryFile: '/src/App.vue', resolver })
    const indexJs = result.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code

    expect(indexJs).toContain('(5).toFixed(2)')
    expect(indexJs).toContain('(-5).toFixed(2)')
    expect(indexJs).not.toMatch(/(?<!\()\b5\.toFixed\(2\)/)
    expect(indexJs).not.toMatch(/(?<!\()-5\.toFixed\(2\)/)
    expect(indexJs).toContain('(undefined ??')
    expect(indexJs).toContain('({"tag":"a"}).hasOwnProperty(\'tag\')')

    // Ensure generated JS parses cleanly with zero SyntaxError
    expect(() => new Function(indexJs)).not.toThrow()
  })
})
