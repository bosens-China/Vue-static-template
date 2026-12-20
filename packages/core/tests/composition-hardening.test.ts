import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compilePage, type StaticDataResolver } from '../src/index.js'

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

describe('Interactive layout children & DemoBlock slot composition hardening', () => {
  it('initializes interactive <ThemeToggle /> inside layout.vue on static batch pages without duplicating ThemeToggle code', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ThemeToggle.vue': `<script setup lang="ts">
const isDark = ref(document.documentElement.classList.contains('dark'))
function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  localStorage.setItem('vst-theme', isDark.value ? 'dark' : 'light')
}
</script>
<template>
  <button @click="toggleTheme">
    <svg v-if="isDark" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" /></svg>
    <svg v-else viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3" /></svg>
  </button>
</template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import ThemeToggle from '../components/ThemeToggle.vue'
const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <div class="site-shell">
    <header>
      <a :href="rootPrefix + 'index.html'">Home</a>
      <ThemeToggle />
    </header>
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/docs/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <article><h1>{{ title }}</h1></article>
</template>`,
      '/src/pages/404.vue': `<template><section><h1>404</h1></section></template>`,
      '/src/pages/static-layout.vue': `<template><div class="pure"><slot /></div></template>`,
    })

    // 1. Static batch page wrapped in layout containing interactive <ThemeToggle />
    const docPage = await compilePage({
      entryFile: '/src/pages/docs/[slug].vue',
      props: { title: '快速上手' },
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'docs/quick-start',
      routePath: '/docs/quick-start',
      rootPrefix: '../',
      resolver,
    })

    expect(docPage.scripts.map((s) => s.fileName)).toEqual([
      'assets/js/pages/docs/quick-start.js',
      'assets/js/components/theme-toggle.js',
      'assets/js/components/layout.js',
    ])

    const entryJs = docPage.scripts.find(
      (s) => s.fileName === 'assets/js/pages/docs/quick-start.js',
    )!.code
    expect(entryJs).toContain("import { initLayout } from '../../components/layout.js'")
    expect(entryJs).toContain('initLayout(document.querySelector(\'[data-c="layout-1"]\'))')
    expect(entryJs).not.toContain('localStorage')

    const layoutJs = docPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/layout.js',
    )!.code
    expect(layoutJs).toContain("import { initThemeToggle } from './theme-toggle.js'")
    expect(layoutJs).toContain(
      'initThemeToggle(root.querySelector(\'[data-c="layout--theme-toggle-1"]\'))',
    )

    const toggleJs = docPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/theme-toggle.js',
    )!.code
    expect(toggleJs).toContain('export function initThemeToggle(root)')
    expect(toggleJs).toMatch(
      /document\.createElementNS\(['"]http:\/\/www\.w3\.org\/2000\/svg['"],\s*['"]svg['"]\)/,
    )
    expect(toggleJs).toMatch(
      /document\.createElementNS\(['"]http:\/\/www\.w3\.org\/2000\/svg['"],\s*['"]circle['"]\)/,
    )
    expect(docPage.html).toContain('<span data-if="theme-toggle-if-1"></span>')

    // 2. 404.vue wrapped in the same interactive layout also initializes cleanly
    const page404 = await compilePage({
      entryFile: '/src/pages/404.vue',
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: '404',
      routePath: '/404',
      resolver,
    })
    const js404 = page404.scripts.find((s) => s.fileName === 'assets/js/pages/404.js')!.code
    expect(js404).toContain("import { initLayout } from '../components/layout.js'")
    expect(js404).toContain('initLayout(document.querySelector(\'[data-c="layout-1"]\'))')

    // 3. Pure static page wrapped in pure static layout STILL emits ZERO JS!
    const pureStatic = await compilePage({
      entryFile: '/src/pages/404.vue',
      layouts: ['/src/pages/static-layout.vue'],
      pagePrefix: '404',
      routePath: '/404',
      resolver,
    })
    expect(pureStatic.scripts).toHaveLength(0)
  })

  it('isolates repeated <DemoBlock> slot wrappers with nested <Counter> and parent-owned reactive bindings', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
const { start = 0 } = defineProps<{ start?: number }>()
const count = ref(start)
function add() {
  count.value++
}
</script>
<template>
  <button class="counter-btn" @click="add">Count: {{ count }}</button>
</template>`,
      '/src/components/DemoBlock.vue': `<script setup lang="ts">
const { title, code } = defineProps<{ title: string; code: string }>()
const showCode = ref(false)
const copied = ref(false)

function toggleCode() {
  if (showCode.value) showCode.value = false
  else showCode.value = true
}

function copyCode() {
  navigator.clipboard?.writeText(code)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 1200)
}
</script>
<template>
  <section class="demo-block">
    <h3>{{ title }}</h3>
    <div class="demo-canvas"><slot /></div>
    <div class="demo-toolbar">
      <button @click="toggleCode">{{ showCode ? '收起源码' : '查看源码' }}</button>
      <button @click="copyCode">{{ copied ? '已复制' : '复制代码' }}</button>
    </div>
    <pre v-show="showCode"><code>{{ code }}</code></pre>
  </section>
</template>`,
      '/src/pages/playground/index.vue': `<script setup lang="ts">
import DemoBlock from '../../components/DemoBlock.vue'
import Counter from '../../components/Counter.vue'

const demo1Code = '<Counter :start="1" />'
const demo2Code = '<input v-model="keyword" />'

const keyword = ref('')
const showPanel = ref(true)
const items = ref<string[]>(['Vue', 'Static'])

function addTag() {
  if (keyword.value.trim()) {
    items.value.push(keyword.value.trim())
    keyword.value = ''
  }
}

function togglePanel() {
  showPanel.value = !showPanel.value
}
</script>
<template>
  <main>
    <DemoBlock title="计数器示例" :code="demo1Code">
      <Counter :start="1" />
      <Counter :start="10" />
    </DemoBlock>
    <DemoBlock title="父级响应式示例" :code="demo2Code">
      <input v-model="keyword" type="text" />
      <button @click="addTag">添加</button>
      <button @click="togglePanel">切换</button>
      <p v-show="showPanel">当前：{{ keyword }}</p>
      <div v-if="items.length > 0">共 {{ items.length }} 项</div>
      <ul>
        <li v-for="item in items">{{ item }}</li>
      </ul>
    </DemoBlock>
  </main>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/playground/index.vue',
      pagePrefix: 'playground/index',
      routePath: '/playground/',
      rootPrefix: '../',
      resolver,
    })

    // HTML has two isolated DemoBlock instances + two isolated Counter instances + parent slot bindings
    expect(result.html).toContain('data-c="demo-block-1"')
    expect(result.html).toContain('data-c="demo-block-2"')
    expect(result.html).toContain('data-c="counter-1"')
    expect(result.html).toContain('data-c="counter-2"')
    expect(result.html).toContain('data-ref="index-input-1"')
    expect(result.html).toContain('data-if="index-if-1"')
    expect(result.html).toContain('data-list="index-list-1"')

    const scriptNames = result.scripts.map((s) => s.fileName)
    expect(scriptNames).toEqual([
      'assets/js/pages/playground/index.js',
      'assets/js/components/counter.js',
      'assets/js/components/demo-block.js',
    ])

    const demoJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/demo-block.js',
    )!.code
    expect(demoJs).toContain('export function initDemoBlock(root, { code } = {})')
    expect(demoJs).toContain('root.querySelector("[data-ref=\\"demo-block-button-1\\"]")')
    expect(demoJs).toContain('root.querySelector("[data-ref=\\"demo-block-pre-1\\"]")')
    // Braceless if/else mutation must inject targeted updateShowCode() in both branches
    expect(demoJs).toMatch(/showCode = false[\s\S]*?updateShowCode\(\)/)
    expect(demoJs).toMatch(/showCode = true[\s\S]*?updateShowCode\(\)/)

    const pageJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/pages/playground/index.js',
    )!.code
    expect(pageJs).toContain("import { initCounter } from '../../components/counter.js'")
    expect(pageJs).toContain("import { initDemoBlock } from '../../components/demo-block.js'")
    expect(pageJs).toContain('initDemoBlock(document.querySelector(\'[data-c="demo-block-1"]\'),')
    expect(pageJs).toContain('initDemoBlock(document.querySelector(\'[data-c="demo-block-2"]\'),')
    expect(pageJs).toContain('initCounter(document.querySelector(\'[data-c="counter-1"]\'),')
    expect(pageJs).toContain('initCounter(document.querySelector(\'[data-c="counter-2"]\'),')
    // Parent-owned slot bindings query page-prefixed selectors cleanly
    expect(pageJs).toContain('document.querySelector("[data-ref=\\"index-input-1\\"]")')
    expect(pageJs).toContain('document.querySelector("[data-if=\\"index-if-1\\"]")')
    expect(pageJs).toContain('document.querySelector("[data-list=\\"index-list-1\\"]")')
  })

  it('binds directly to root when a child component root element itself carries v-show, @click, :class, or useTemplateRef', async () => {
    const resolver = createMemoryResolver({
      '/src/components/BackToTop.vue': `<script setup lang="ts">
const visible = ref(false)
const btnEl = useTemplateRef('topBtn')
function handleScroll() {
  visible.value = window.scrollY > 200
}
function scrollTop() {
  btnEl.value?.blur()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
window.addEventListener('scroll', handleScroll)
</script>
<template>
  <button ref="topBtn" v-show="visible" :class="{ active: visible }" @click="scrollTop">
    回到顶部
  </button>
</template>`,
      '/src/components/SimpleToggle.vue': `<script setup lang="ts">
const on = ref(false)
function toggle() {
  on.value = !on.value
}
</script>
<template>
  <button v-show="true" @click="toggle">{{ on ? '开' : '关' }}</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import BackToTop from '../components/BackToTop.vue'
import SimpleToggle from '../components/SimpleToggle.vue'
</script>
<template>
  <main>
    <BackToTop />
    <SimpleToggle />
  </main>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      pagePrefix: 'index',
      resolver,
    })

    const backJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/back-to-top.js',
    )!.code
    expect(backJs).toContain('const btnEl = root')
    expect(backJs).not.toContain('root.querySelector("[data-ref=\\"topBtn\\"]")')
    expect(backJs).toMatch(/btnEl\.addEventListener\(['"]click['"],\s*scrollTop\)/)

    const toggleJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/simple-toggle.js',
    )!.code
    expect(toggleJs).toContain('= root')
    expect(toggleJs).not.toContain('root.querySelector("[data-ref=\\"simple-toggle-button-1\\"]")')
  })
})
