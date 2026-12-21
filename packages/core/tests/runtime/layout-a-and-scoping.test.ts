import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('Layout A asset paths, on-demand data-v pruning, and fine-grained ref updates', () => {
  it('emits Layout A assets/css/* & assets/js/* with exact relative imports at depth 0, depth 1, and scriptFileName override', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
import { debounce } from 'lodash-es'
const count = ref(0)
const inc = debounce(() => {
  count.value++
}, 50)
</script>
<template>
  <button class="counter-btn" @click="inc">{{ count }}</button>
</template>
<style scoped>
.counter-btn {
  padding: 6px 12px;
}
</style>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Counter from '../components/Counter.vue'
import dayjs from 'dayjs'
const stamp = ref(dayjs().format('YYYY'))
</script>
<template>
  <main class="home">
    <p>{{ stamp }}</p>
    <Counter />
  </main>
</template>
<style scoped>
.home {
  max-width: 960px;
}
</style>`,
      '/src/pages/playground/index.vue': `<script setup lang="ts">
import Counter from '../../components/Counter.vue'
import dayjs from 'dayjs'
const stamp = ref(dayjs().format('YYYY'))
</script>
<template>
  <main>
    <p>{{ stamp }}</p>
    <Counter />
  </main>
</template>`,
    })

    const rootRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      pagePrefix: 'index',
      resolver,
    })
    expect(rootRes.styles.map((s) => s.fileName)).toEqual([
      'assets/css/components/counter.css',
      'assets/css/pages/index.css',
    ])
    expect(rootRes.scripts.map((s) => s.fileName)).toEqual([
      'assets/js/pages/index.js',
      'assets/js/components/counter.js',
    ])
    const rootJs = rootRes.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(rootJs).toContain("import { initCounter } from '../components/counter.js'")
    expect(rootJs).toMatch(/import dayjs from ['"]\.\.\/vendor\/dayjs\.js['"]/)

    const nestedRes = await compilePage({
      entryFile: '/src/pages/playground/index.vue',
      pagePrefix: 'playground/index',
      resolver,
    })
    const nestedJs = nestedRes.scripts.find(
      (s) => s.fileName === 'assets/js/pages/playground/index.js',
    )!.code
    expect(nestedJs).toContain("import { initCounter } from '../../components/counter.js'")
    expect(nestedJs).toMatch(/import dayjs from ['"]\.\.\/\.\.\/vendor\/dayjs\.js['"]/)

    const customRes = await compilePage({
      entryFile: '/src/pages/playground/index.vue',
      pagePrefix: 'docs/intro',
      scriptFileName: 'assets/js/pages/docs-slug.js',
      styleFileName: 'assets/css/components/docs-slug.css',
      resolver,
    })
    const customJs = customRes.scripts.find(
      (s) => s.fileName === 'assets/js/pages/docs-slug.js',
    )!.code
    expect(customJs).toContain("import { initCounter } from '../components/counter.js'")
    expect(customJs).toMatch(/import dayjs from ['"]\.\.\/vendor\/dayjs\.js['"]/)
  })

  it('prunes data-v-* on unmatched elements (including SVG children) while safely matching nested, dynamic :class, and * selectors', async () => {
    const toggleRes = await compileSfc(
      `<script setup lang="ts">
const isDark = ref(false)
function toggle() {
  isDark.value = !isDark.value
}
</script>
<template>
  <button class="theme-toggle" @click="toggle">
    <svg class="static-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" /></svg>
    <svg v-if="isDark" viewBox="0 0 24 24"><path d="M0 0" /></svg>
  </button>
</template>
<style scoped>
.theme-toggle {
  cursor: pointer;
}
</style>`,
      '/src/components/ThemeToggle.vue',
    )
    expect(toggleRes.html).toContain('class="theme-toggle" data-v-theme-toggle')
    expect(toggleRes.html).toContain('<svg viewBox="0 0 24 24" class="static-icon">')
    expect(toggleRes.html).toContain('<circle cx="12" cy="12" r="5"></circle>')
    expect(toggleRes.html.match(/data-v-theme-toggle/g)).toHaveLength(1)
    expect(toggleRes.js).not.toContain("setAttribute('data-v-theme-toggle'")

    const cardRes = await compileSfc(
      `<script setup lang="ts">
const active = ref(true)
</script>
<template>
  <div class="card">
    <h2>Title</h2>
    <p class="plain">Unstyled text</p>
    <span :class="{ active }">Status</span>
  </div>
</template>
<style scoped>
.card {
  padding: 16px;

  h2 {
    font-weight: 700;
  }
}
.active {
  color: green;
}
</style>`,
      '/src/components/Card.vue',
    )
    expect(cardRes.html).toContain('<div class="card" data-v-card>')
    expect(cardRes.html).toContain('<h2 data-v-card>Title</h2>')
    expect(cardRes.html).toContain('<p class="plain">Unstyled text</p>')
    expect(cardRes.html).toContain('data-v-card>Status</span>')

    const universalRes = await compileSfc(
      `<template>
  <div><span>Inside</span></div>
</template>
<style scoped>
* {
  box-sizing: border-box;
}
</style>`,
      '/src/components/ResetBox.vue',
    )
    expect(universalRes.html).toContain('<div data-v-reset-box>')
    expect(universalRes.html).toContain('<span data-v-reset-box>Inside</span>')
  })

  it('emits fine-grained per-ref update functions so typing in draft never triggers renderList1 or renderIf1', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const draft = ref('')
const tasks = ref<string[]>(['阅读文档', '体验编译'])
const taskCount = computed(() => tasks.value.length)
const showDetail = ref(false)

function addTask() {
  if (!draft.value.trim()) return
  tasks.value.push(draft.value.trim())
  draft.value = ''
}

function toggleDetail() {
  showDetail.value = !showDetail.value
}
</script>
<template>
  <section>
    <input v-model="draft" type="text" />
    <p class="preview">{{ draft }}</p>
    <button @click="addTask">添加</button>
    <span class="count">{{ taskCount }}</span>
    <ul>
      <li v-for="t in tasks">{{ t }}</li>
    </ul>
    <button @click="toggleDetail">详情</button>
    <div v-show="showDetail">详情面板</div>
    <p v-if="showDetail">已展开</p>
  </section>
</template>`,
      '/src/pages/playground/index.vue',
    )

    // Collection ref (`tasks`) auto-selects signal mode with isolated per-binding effects
    expect(res.js).toContain('renderIf1(__init1)')
    expect(res.js).toContain('renderList1(__init2)')
    expect(res.js).toContain('tasks.value.push(draft.value.trim())')

    // Primitive-only refs remain 0 B erased with fine-grained per-ref update functions
    const erased = await compileSfc(
      `<script setup lang="ts">
const draft = ref('')
const count = ref(2)
const showDetail = ref(false)
function bump() {
  if (!draft.value.trim()) return
  count.value++
  draft.value = ''
}
function toggleDetail() {
  showDetail.value = !showDetail.value
}
</script>
<template>
  <section>
    <input v-model="draft" type="text" />
    <p class="preview">{{ draft }}</p>
    <button @click="bump">添加</button>
    <span class="count">{{ count }}</span>
    <button @click="toggleDetail">详情</button>
    <div v-show="showDetail">详情面板</div>
    <p v-if="showDetail">已展开</p>
  </section>
</template>`,
      '/src/pages/playground/erased.vue',
    )

    expect(erased.js).toContain('function updateDraft()')
    expect(erased.js).toContain('function updateCount()')
    expect(erased.js).toContain('function updateShowDetail()')
    expect(erased.js).not.toContain('function update()')

    const draftFn = /function updateDraft\(\) \{([\s\S]*?)\n\}/.exec(erased.js)?.[1] ?? ''
    const detailFn = /function updateShowDetail\(\) \{([\s\S]*?)\n\}/.exec(erased.js)?.[1] ?? ''

    expect(draftFn).toContain('draft')
    expect(draftFn).not.toContain('renderIf1')
    expect(detailFn).toContain('renderIf1()')
    expect(detailFn).toContain('style.display')
    expect(erased.js).toMatch(/addEventListener\('input'[\s\S]*?updateDraft\(\)/)

    const bumpFn = /function bump\(\) \{([\s\S]*?)\n\}/.exec(erased.js)?.[1] ?? ''
    expect(bumpFn).toContain('updateCount()')
    expect(bumpFn).toContain('updateDraft()')
    expect(bumpFn).not.toContain('updateShowDetail()')
  })
})
