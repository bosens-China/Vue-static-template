import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('nested layouts and nested pagePrefix JS imports', () => {
  it('wraps nested layouts (outermost -> innermost) with distinct CSS/scope IDs, currentPath/pageTitle props, and zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/layout.vue': `<script setup lang="ts">
const { currentPath = '/', pageTitle = '默认站点' } = defineProps<{
  currentPath?: string
  pageTitle?: string
}>()
</script>
<template>
  <div class="site-shell" :data-route="currentPath">
    <header class="site-header">{{ pageTitle }}</header>
    <div class="site-body"><slot /></div>
  </div>
</template>
<style scoped>
.site-shell {
  min-height: 100vh;
}
</style>`,
      '/src/pages/guide/layout.vue': `<script setup lang="ts">
const { currentPath = '/guide/' } = defineProps<{ currentPath?: string }>()
</script>
<template>
  <section class="guide-shell">
    <aside :class="{ active: currentPath === '/guide/syntax' }">文档侧栏</aside>
    <article class="guide-content"><slot /></article>
  </section>
</template>
<style scoped>
.guide-shell {
  display: grid;
}
</style>`,
      '/src/pages/guide/syntax.vue': `<script setup lang="ts">
definePageMeta({
  title: '语法规范',
  description: '单一规范 Vue 3 语法清单',
})
</script>
<template>
  <h1 class="syntax-title">语法规范正文</h1>
</template>
<style scoped>
.syntax-title {
  color: emerald;
}
</style>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/guide/syntax.vue',
      layouts: ['/src/pages/layout.vue', '/src/pages/guide/layout.vue'],
      pagePrefix: 'guide/syntax',
      routePath: '/guide/syntax',
      resolver,
    })

    expect(result.scripts).toHaveLength(0)
    expect(result.meta).toEqual({
      title: '语法规范',
      description: '单一规范 Vue 3 语法清单',
    })

    const shellIdx = result.html.indexOf('site-shell')
    const guideIdx = result.html.indexOf('guide-shell')
    const contentIdx = result.html.indexOf('语法规范正文')
    expect(shellIdx).toBeGreaterThan(-1)
    expect(guideIdx).toBeGreaterThan(shellIdx)
    expect(contentIdx).toBeGreaterThan(guideIdx)

    expect(result.html).toContain('data-route="/guide/syntax"')
    expect(result.html).toContain('class="site-shell" data-v-layout')
    expect(result.html).toContain('<header class="site-header">语法规范</header>')
    expect(result.html).toContain('class="guide-shell" data-v-guide-layout')
    expect(result.html).toContain('<aside class="active">文档侧栏</aside>')

    const styleNames = result.styles.map((s) => s.fileName)
    expect(styleNames).toContain('assets/css/pages/guide/syntax.css')
    expect(styleNames).toContain('assets/css/components/layout.css')
    expect(styleNames).toContain('assets/css/components/guide-layout.css')

    const rootLayoutCss = result.styles.find(
      (s) => s.fileName === 'assets/css/components/layout.css',
    )!.code
    const guideLayoutCss = result.styles.find(
      (s) => s.fileName === 'assets/css/components/guide-layout.css',
    )!.code
    expect(rootLayoutCss).toContain('.site-shell[data-v-layout]')
    expect(guideLayoutCss).toContain('.guide-shell[data-v-guide-layout]')

    expect(result.usedFiles).toContain('/src/pages/guide/syntax.vue')
    expect(result.usedFiles).toContain('/src/pages/layout.vue')
    expect(result.usedFiles).toContain('/src/pages/guide/layout.vue')
  })

  it('computes accurate relative JS imports for nested pagePrefix and interactive layouts', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
import { debounce } from 'lodash-es'
const { start = 0 } = defineProps<{ start?: number }>()
const count = ref(start)
const handleAdd = debounce(() => {
  count.value++
}, 100)
</script>
<template>
  <button @click="handleAdd">计数：{{ count }}</button>
</template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
const open = ref(false)
function toggleMenu() {
  open.value = !open.value
}
</script>
<template>
  <div class="root-layout">
    <button @click="toggleMenu">菜单</button>
    <nav v-show="open">导航栏</nav>
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/guide/reactivity.vue': `<script setup lang="ts">
import dayjs from 'dayjs'
import Counter from '../../components/Counter.vue'
definePageMeta({ title: '响应式演示' })
const label = ref(dayjs().format('YYYY'))
</script>
<template>
  <div>
    <p>{{ label }}</p>
    <Counter :start="5" />
  </div>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/guide/reactivity.vue',
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'guide/reactivity',
      routePath: '/guide/reactivity',
      resolver,
    })

    const scriptNames = result.scripts.map((s) => s.fileName)
    expect(scriptNames).toContain('assets/js/pages/guide/reactivity.js')
    expect(scriptNames).toContain('assets/js/components/counter.js')
    expect(scriptNames).toContain('assets/js/components/layout.js')

    const pageJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/pages/guide/reactivity.js',
    )!.code
    expect(pageJs).toContain("import { initCounter } from '../../components/counter.js'")
    expect(pageJs).toContain("import { initLayout } from '../../components/layout.js'")
    expect(pageJs).toMatch(/import dayjs from ['"]\.\.\/\.\.\/vendor\/dayjs\.js['"]/)
    expect(pageJs).not.toContain('definePageMeta')

    const counterJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/counter.js',
    )!.code
    expect(counterJs).toMatch(/import \{ debounce \} from ['"]\.\.\/vendor\/lodash-es\.js['"]/)

    const layoutJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/layout.js',
    )!.code
    expect(layoutJs).toContain('export function initLayout(root)')

    const deepResult = await compilePage({
      entryFile: '/src/pages/guide/reactivity.vue',
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'guide/advanced/reactivity',
      routePath: '/guide/advanced/reactivity',
      resolver,
    })
    const deepJs = deepResult.scripts.find(
      (s) => s.fileName === 'assets/js/pages/guide/advanced/reactivity.js',
    )!.code
    expect(deepJs).toContain("import { initCounter } from '../../../components/counter.js'")
    expect(deepJs).toContain("import { initLayout } from '../../../components/layout.js'")
    expect(deepJs).toMatch(/import dayjs from ['"]\.\.\/\.\.\/\.\.\/vendor\/dayjs\.js['"]/)
  })
})
