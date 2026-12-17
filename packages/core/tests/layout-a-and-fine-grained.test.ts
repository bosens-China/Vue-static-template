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

describe('Layout A asset paths, on-demand data-v pruning, and fine-grained ref updates', () => {
  it('emits Layout A assets/css/* & assets/js/* with exact relative imports at depth 0, depth 1, and scriptFileName override', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script>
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
      '/src/pages/index.vue': `<script>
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
      '/src/pages/playground/index.vue': `<script>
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

    // Depth 0: assets/js/pages/index.js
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
    expect(rootJs).toContain("import dayjs from '../vendor/dayjs.js'")

    // Depth 1: assets/js/pages/playground/index.js
    const nestedRes = await compilePage({
      entryFile: '/src/pages/playground/index.vue',
      pagePrefix: 'playground/index',
      resolver,
    })
    const nestedJs = nestedRes.scripts.find(
      (s) => s.fileName === 'assets/js/pages/playground/index.js',
    )!.code
    expect(nestedJs).toContain("import { initCounter } from '../../components/counter.js'")
    expect(nestedJs).toContain("import dayjs from '../../vendor/dayjs.js'")

    // Explicit scriptFileName override: assets/js/pages/docs-slug.js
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
    expect(customJs).toContain("import dayjs from '../vendor/dayjs.js'")
  })

  it('prunes data-v-* on unmatched elements (including SVG children) while safely matching nested, dynamic :class, and * selectors', async () => {
    // 1. ThemeToggle: only .theme-toggle gets data-v-theme-toggle; <svg>/<circle>/<path> stay clean
    const toggleRes = await compileSfc(
      `<script>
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

    // 2. Nested CSS (.card { h2 { ... } }) & dynamic :class
    const cardRes = await compileSfc(
      `<script>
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

    // 3. Universal selector * safely falls back to scoping all elements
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
      `<script>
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

    // Separate fine-grained update functions exist
    expect(res.js).toContain('function updateDraft()')
    expect(res.js).toContain('function updateTasks()')
    expect(res.js).toContain('function updateShowDetail()')
    expect(res.js).not.toContain('function update()')

    // Extract each function body and verify strict isolation
    const draftFn = /function updateDraft\(\) \{([\s\S]*?)\n\}/.exec(res.js)?.[1] ?? ''
    const tasksFn = /function updateTasks\(\) \{([\s\S]*?)\n\}/.exec(res.js)?.[1] ?? ''
    const detailFn = /function updateShowDetail\(\) \{([\s\S]*?)\n\}/.exec(res.js)?.[1] ?? ''

    // Typing in draft ONLY syncs draft bindings, NEVER renderList1() or renderIf1()!
    expect(draftFn).toContain('draft')
    expect(draftFn).not.toContain('renderList1')
    expect(draftFn).not.toContain('renderIf1')

    // tasks update calls renderList1() and transitive computed getTaskCount(), NEVER renderIf1()
    expect(tasksFn).toContain('renderList1()')
    expect(tasksFn).toContain('getTaskCount()')
    expect(tasksFn).not.toContain('renderIf1')

    // showDetail update toggles display and calls renderIf1(), NEVER renderList1()
    expect(detailFn).toContain('renderIf1()')
    expect(detailFn).toContain('style.display')
    expect(detailFn).not.toContain('renderList1')

    // v-model="draft" listener calls ONLY updateDraft()
    expect(res.js).toMatch(/addEventListener\('input'[\s\S]*?updateDraft\(\)/)

    // addTask() calls updateTasks() after push and updateDraft() after clearing draft
    const addTaskFn = /function addTask\(\) \{([\s\S]*?)\n\}/.exec(res.js)?.[1] ?? ''
    expect(addTaskFn).toContain('updateTasks()')
    expect(addTaskFn).toContain('updateDraft()')
    expect(addTaskFn).not.toContain('updateShowDetail()')
  })

  it('handles @/ alias imports as static data, survives browser-only ref initializers, emits updates in switch/braceless loops, and guards destructured dynamic v-for', async () => {
    const resolver: StaticDataResolver = {
      resolveImport(specifier) {
        if (specifier === '@/data/info.json') return '/src/data/info.json'
        return null
      },
      readFile(filePath) {
        if (filePath === '/src/pages/ReviewCase.vue') {
          return `<script>
import info from '@/data/info.json'

const label = info.label
const isDark = ref(document.documentElement.classList.contains('dark'))
const count = ref(42)
const rows = ref([{ label: '动态项', id: 1 }])

function applyAction(action: string) {
  switch (action) {
    case 'inc':
      count.value++
      break
    case 'reset':
      count.value = 0
      break
  }
  for (let i = 0; i < 2; i++) count.value += i
}
</script>
<template>
  <div>
    <span class="static-label">{{ label }}</span>
    <span class="initial-count">{{ count }}</span>
    <p v-if="isDark">暗色</p>
    <ul>
      <li v-for="{ label, id } in rows">{{ id }}:{{ label }}</li>
    </ul>
    <button @click="applyAction('inc')">Go</button>
  </div>
</template>`
        }
        throw new Error(`Missing: ${filePath}`)
      },
      async loadStaticData(filePath) {
        if (filePath === '/src/data/info.json') {
          return { default: { label: '来自别名的静态标签' } }
        }
        throw new Error(`Missing data: ${filePath}`)
      },
    }

    const res = await compilePage({
      entryFile: '/src/pages/ReviewCase.vue',
      pagePrefix: 'review',
      resolver,
    })

    // 1. `@/data/info.json` MUST NOT be treated as a bare npm package
    expect(res.npmImports).toHaveLength(0)
    expect(res.html).toContain('来自别名的静态标签')

    // 2. Subsequent static ref `count` still gets its initial value 42 despite browser-only `isDark` ref before it
    expect(res.html).toContain('>42</span>')

    const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/review.js')!.code

    // 3. Switch cases & braceless loop emit updateCount()
    expect(js).toMatch(/case 'inc':[\s\S]*?count\+\+[\s\S]*?updateCount\(\)/)
    expect(js).toMatch(/case 'reset':[\s\S]*?count = 0[\s\S]*?updateCount\(\)/)
    expect(js).toMatch(
      /for \(let i = 0; i < 2; i\+\+\) \{[\s\S]*?count \+= i[\s\S]*?updateCount\(\)/,
    )

    // 4. Null guards on renderIf1 / renderList1 and destructured `{ label, id }` NOT clobbered by static `label`
    expect(js).toContain('if (!review_case_if_1El) return')
    expect(js).toContain('if (!review_case_list_1El) return')
    expect(js).toContain('for (const [{ label, id }] of __entries)')
    expect(js).not.toContain('来自别名的静态标签')
  })

  it('pre-renders static-initial v-if/v-for with scoped CSS, skips redundant initial JS calls, and falls back safely for browser-only or interactive branches', async () => {
    // 1. Static initial list + v-if/v-else + empty static list
    const staticInit = await compileSfc(
      `<script>
const tasks = ref<string[]>(['A', 'B'])
const empty = ref<string[]>([])
const show = ref(false)

function addTask() {
  tasks.value.push('C')
}
function toggleShow() {
  show.value = !show.value
}
</script>
<template>
  <ul class="task-list">
    <li v-for="t in tasks" class="task-item">{{ t }}</li>
  </ul>
  <ul class="empty-list">
    <li v-for="e in empty">{{ e }}</li>
  </ul>
  <p v-if="show">已展开</p>
  <p v-else class="collapsed-tip">已折叠</p>
  <button @click="addTask">加任务</button>
  <button @click="toggleShow">切换</button>
</template>
<style scoped>
.task-item {
  color: green;
}
</style>`,
      '/src/PrerenderDemo.vue',
    )

    // Pre-rendered HTML includes initial items with scoped CSS and the matched v-else branch
    expect(staticInit.html).toContain('<li class="task-item" data-v-prerender-demo>A</li>')
    expect(staticInit.html).toContain('<li class="task-item" data-v-prerender-demo>B</li>')
    expect(staticInit.html).toContain('<p class="collapsed-tip">已折叠</p>')
    expect(staticInit.html).not.toContain('已展开')
    expect(staticInit.html).toContain('class="empty-list" data-list="prerender-demo-list-2"></ul>')

    // Per-ref updaters still call renderList1 / renderIf1 on mutation, but ZERO initial calls on load
    expect(staticInit.js).toMatch(/function updateTasks\(\) \{\s*renderList1\(\)\s*\}/)
    expect(staticInit.js).toMatch(/function updateShow\(\) \{\s*renderIf1\(\)\s*\}/)
    expect(staticInit.js).not.toMatch(/\nupdateTasks\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nupdateEmpty\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nupdateShow\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderList1\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderList2\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderIf1\(\)\n/)

    // 2. Browser-dependent ref (document.documentElement...) keeps empty container and calls initial renderIf1
    const browserInit = await compileSfc(
      `<script>
const isDark = ref(document.documentElement.classList.contains('dark'))
function toggle() {
  isDark.value = !isDark.value
}
</script>
<template>
  <button @click="toggle">
    <span v-if="isDark">暗色</span>
    <span v-else>亮色</span>
  </button>
</template>`,
      '/src/BrowserTheme.vue',
    )
    expect(browserInit.html).toContain('<span data-if="browser-theme-if-1"></span>')
    expect(browserInit.html).not.toContain('暗色')
    expect(browserInit.html).not.toContain('亮色')
    expect(browserInit.js).toMatch(/\nupdateIsDark\(\)\n/)

    // 3. Dynamic v-for item containing @click listener falls back to empty container + initial renderList1
    const interactiveItem = await compileSfc(
      `<script>
const tags = ref<string[]>(['Vue', 'Static'])
function removeTag(i: number) {
  tags.value.splice(i, 1)
}
</script>
<template>
  <ul>
    <li v-for="(tag, idx) in tags">
      <button @click="removeTag(idx)">{{ tag }}</button>
    </li>
  </ul>
</template>`,
      '/src/InteractiveList.vue',
    )
    expect(interactiveItem.html).toContain('<ul data-list="interactive-list-list-1"></ul>')
    expect(interactiveItem.js).toMatch(/\nupdateTags\(\)\n/)
  })

  it('preserves non-ref .value property accesses in computed() static pre-rendering (audit Medium #1)', async () => {
    const res = await compileSfc(
      `<script>
const options = ref([
  { value: 'a', label: '选项 A' },
  { value: 'b', label: '选项 B' },
])
const selected = ref('b')
const matched = computed(() => options.value.filter((opt) => opt.value === selected.value))
const activeLabel = computed(() => matched.value[0]?.label ?? '')

function selectA() {
  selected.value = 'a'
}
</script>
<template>
  <div>
    <p class="active">{{ activeLabel }}</p>
    <ul>
      <li v-for="item in matched">{{ item.label }}</li>
    </ul>
    <button @click="selectA">选 A</button>
  </div>
</template>`,
      '/src/OptionFilter.vue',
    )

    // Must NOT strip `opt.value` -> must pre-render 选项 B accurately!
    expect(res.html).toContain('<li>选项 B</li>')
    expect(res.html).not.toContain('<li>选项 A</li>')
    expect(res.html).toContain('>选项 B</p>')
    // Pre-rendered dynamic v-for skips redundant initial renderList1()
    expect(res.js).not.toMatch(/\nrenderList1\(\)\n/)
    expect(res.js).toContain('opt.value === selected')
  })

  it('preserves runtime defineProps in reusable interactive child components across multiple instances (audit Medium #2)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/StepCounter.vue': `<script>
const { step = 1 } = defineProps<{ step?: number }>()
const count = ref(1)
const doubleStep = step * 2

function inc() {
  count.value++
}
</script>
<template>
  <div class="step-box">
    <button @click="inc">{{ count * step + doubleStep }}</button>
  </div>
</template>
<style scoped>
.step-box {
  padding: 4px;
}
</style>`,
      '/src/pages/index.vue': `<script>
import StepCounter from '../components/StepCounter.vue'
</script>
<template>
  <main class="page">
    <StepCounter :step="2" />
    <StepCounter :step="5" />
  </main>
</template>
<style scoped>
.page {
  margin: 0;
}
</style>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      pagePrefix: 'index',
      resolver,
    })

    // Hint #1: component CSS precedes page CSS in CompilePageResult.styles
    expect(res.styles.map((s) => s.fileName)).toEqual([
      'assets/css/components/step-counter.css',
      'assets/css/pages/index.css',
    ])

    // Shared component JS must receive `step` as runtime prop instead of baking literal `2`
    const compJs = res.scripts.find(
      (s) => s.fileName === 'assets/js/components/step-counter.js',
    )!.code
    expect(compJs).toContain('export function initStepCounter(root, { step = 1 } = {})')
    expect(compJs).toContain('count * step + doubleStep')
    expect(compJs).toContain('const doubleStep = step * 2')

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain(
      'initStepCounter(document.querySelector(\'[data-c="step-counter-1"]\'), { step: 2 })',
    )
    expect(pageJs).toContain(
      'initStepCounter(document.querySelector(\'[data-c="step-counter-2"]\'), { step: 5 })',
    )
  })
})
