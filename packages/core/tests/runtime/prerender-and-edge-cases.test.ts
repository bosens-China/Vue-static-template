import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc, type StaticDataResolver } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('static pre-rendering, alias static data, and runtime defineProps edge cases', () => {
  it('handles @/ alias imports as static data, survives browser-only ref initializers, emits updates in switch/braceless loops, and guards destructured dynamic v-for', async () => {
    const resolver: StaticDataResolver = {
      resolveImport(specifier) {
        if (specifier === '@/data/info.json') return '/src/data/info.json'
        return null
      },
      readFile(filePath) {
        if (filePath === '/src/pages/ReviewCase.vue') {
          return `<script setup lang="ts">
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

    expect(res.npmImports).toHaveLength(0)
    expect(res.html).toContain('来自别名的静态标签')
    expect(res.html).toContain('>42</span>')

    const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/review.js')!.code

    expect(js).toMatch(/case ['"]inc['"]:[\s\S]*?count\+\+;?[\s\S]*?updateCount\(\)/)
    expect(js).toMatch(/case ['"]reset['"]:[\s\S]*?count = 0;?[\s\S]*?updateCount\(\)/)
    expect(js).toMatch(
      /for \(let i = 0; i < 2; i\+\+\) \{[\s\S]*?count \+= i[\s\S]*?updateCount\(\)/,
    )

    expect(js).toContain('if (!review_case_if_1El) return')
    expect(js).toContain('if (!review_case_list_1El) return')
    expect(js).toContain('for (const [{ label, id }] of __entries)')
    expect(js).not.toContain('来自别名的静态标签')
  })

  it('pre-renders static-initial v-if/v-for with scoped CSS, skips redundant initial JS calls, and falls back safely for browser-only or interactive branches', async () => {
    const staticInit = await compileSfc(
      `<script setup lang="ts">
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

    expect(staticInit.html).toContain('<li class="task-item" data-v-prerender-demo>A</li>')
    expect(staticInit.html).toContain('<li class="task-item" data-v-prerender-demo>B</li>')
    expect(staticInit.html).toContain('<p class="collapsed-tip">已折叠</p>')
    expect(staticInit.html).not.toContain('已展开')
    expect(staticInit.html).toContain('class="empty-list" data-list="prerender-demo-list-2"></ul>')

    expect(staticInit.js).toMatch(/function updateTasks\(\) \{\s*renderList1\(\)\s*\}/)
    expect(staticInit.js).toMatch(/function updateShow\(\) \{\s*renderIf1\(\)\s*\}/)
    expect(staticInit.js).not.toMatch(/\nupdateTasks\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nupdateEmpty\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nupdateShow\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderList1\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderList2\(\)\n/)
    expect(staticInit.js).not.toMatch(/\nrenderIf1\(\)\n/)

    const browserInit = await compileSfc(
      `<script setup lang="ts">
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

    const interactiveItem = await compileSfc(
      `<script setup lang="ts">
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
      `<script setup lang="ts">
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

    expect(res.html).toContain('<li>选项 B</li>')
    expect(res.html).not.toContain('<li>选项 A</li>')
    expect(res.html).toContain('>选项 B</p>')
    expect(res.js).not.toMatch(/\nrenderList1\(\)\n/)
    expect(res.js).toContain('opt.value === selected')
  })

  it('preserves runtime defineProps in reusable interactive child components across multiple instances (audit Medium #2)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/StepCounter.vue': `<script setup lang="ts">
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
      '/src/pages/index.vue': `<script setup lang="ts">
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

    expect(res.styles.map((s) => s.fileName)).toEqual([
      'assets/css/components/step-counter.css',
      'assets/css/pages/index.css',
    ])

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

  it('namespaces nested data-c, guards non-JSON ref folding, respects slot v-if, and cascades browser demotion', async () => {
    const baseResolver = createMemoryResolver({
      '/src/utils/cfg.ts': '',
      '/src/components/Sw.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const on = ref(false)
function flip() { on.value = !on.value }
</script><template><button @click="flip">{{ on }}</button></template>`,
      '/src/components/Bar.vue': `<script setup lang="ts">
import Sw from './Sw.vue'
</script><template><header><Sw /></header></template>`,
      '/src/components/CondTable.vue': `<script setup lang="ts">
const { show = false } = defineProps<{ show?: boolean }>()
</script><template><table><tbody><slot v-if="show" name="body" /></tbody></table></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { CONFIG, readStorage } from '../utils/cfg'
import Bar from '../components/Bar.vue'
import Sw from '../components/Sw.vue'
import CondTable from '../components/CondTable.vue'
const saved = readStorage()
const fallback = saved || 'light'
const cfg = ref(CONFIG)
const rows = ref(['x'])
function ping() { return fallback + String(cfg.value) }
</script>
<template><main><Bar /><Sw /><CondTable :show="false"><template #body><tr v-for="r in rows"><td>{{ r }}</td></tr></template></CondTable><button @click="ping">go</button></main></template>`,
    })
    const resolver: StaticDataResolver = {
      ...baseResolver,
      async loadStaticData(filePath) {
        if (filePath === '/src/utils/cfg.ts') {
          return {
            CONFIG: { format: (n: number) => String(n) },
            readStorage: () => {
              throw new ReferenceError('localStorage is not defined')
            },
          }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('data-c="bar--sw-1"')
    expect(res.html).toContain('data-c="sw-1"')
    expect(res.html).toContain('<tbody></tbody>')

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain("import { CONFIG, readStorage } from '../utils/cfg.js'")
    expect(pageJs).not.toContain('let cfg = {}')
    expect(pageJs).toContain('const saved = readStorage()')
    expect(pageJs).toMatch(/const fallback = saved \|\| ['"]light['"]/)
  })
})
