import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage, type StaticDataResolver } from '../src/index.js'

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

describe('v2 definePageMeta, nested layouts, and nested pagePrefix', () => {
  it('parses static definePageMeta and keeps pure static pages at zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/index.vue': `<script>
definePageMeta({
  title: 'Vue Static 首页',
  description: '零 VDOM 的静态编译框架',
  lang: 'zh-CN',
  meta: {
    'og:title': 'Vue Static',
    author: 'Vue Static Team',
  },
})
</script>
<template>
  <main><h1>欢迎使用</h1></main>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
    })

    expect(result.meta).toEqual({
      title: 'Vue Static 首页',
      description: '零 VDOM 的静态编译框架',
      lang: 'zh-CN',
      meta: {
        'og:title': 'Vue Static',
        author: 'Vue Static Team',
      },
    })
    expect(result.scripts).toHaveLength(0)
    expect(result.html).toContain('<h1>欢迎使用</h1>')
  })

  it('rejects non-static expressions in definePageMeta with clear Chinese error', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/bad.vue': `<script>
const dynamicTitle = '动态标题'
definePageMeta({
  title: dynamicTitle,
})
</script>
<template><p>bad</p></template>`,
    })

    await expect(compilePage({ entryFile: '/src/pages/bad.vue', resolver })).rejects.toMatchObject({
      diagnostic: {
        code: 'INVALID_PAGE_META',
        file: '/src/pages/bad.vue',
      },
    })

    try {
      await compilePage({ entryFile: '/src/pages/bad.vue', resolver })
    } catch (err) {
      expect(err).toBeInstanceOf(VueStaticCompileError)
      expect(/[\u4e00-\u9fa5]/.test((err as VueStaticCompileError).diagnostic.message)).toBe(true)
    }
  })

  it('wraps nested layouts (outermost -> innermost) with distinct CSS/scope IDs, currentPath/pageTitle props, and zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/layout.vue': `<script>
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
      '/src/pages/guide/layout.vue': `<script>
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
      '/src/pages/guide/syntax.vue': `<script>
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

    // Pure static page + pure static layouts -> ZERO JS!
    expect(result.scripts).toHaveLength(0)
    expect(result.meta).toEqual({
      title: '语法规范',
      description: '单一规范 Vue 3 语法清单',
    })

    // Outermost layout wraps inner guide layout which wraps page content
    const shellIdx = result.html.indexOf('site-shell')
    const guideIdx = result.html.indexOf('guide-shell')
    const contentIdx = result.html.indexOf('语法规范正文')
    expect(shellIdx).toBeGreaterThan(-1)
    expect(guideIdx).toBeGreaterThan(shellIdx)
    expect(contentIdx).toBeGreaterThan(guideIdx)

    // Props injected cleanly & on-demand data-v only on styled elements (.site-shell, .guide-shell, .syntax-title)
    expect(result.html).toContain('data-route="/guide/syntax"')
    expect(result.html).toContain('class="site-shell" data-v-layout')
    expect(result.html).toContain('<header class="site-header">语法规范</header>')
    expect(result.html).toContain('class="guide-shell" data-v-guide-layout')
    expect(result.html).toContain('<aside class="active">文档侧栏</aside>')

    // Distinct CSS files & scope attributes (Layout A)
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

    // usedFiles tracks page + both layouts
    expect(result.usedFiles).toContain('/src/pages/guide/syntax.vue')
    expect(result.usedFiles).toContain('/src/pages/layout.vue')
    expect(result.usedFiles).toContain('/src/pages/guide/layout.vue')
  })

  it('computes accurate relative JS imports for nested pagePrefix and interactive layouts', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script>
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
      '/src/pages/layout.vue': `<script>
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
      '/src/pages/guide/reactivity.vue': `<script>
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
    expect(pageJs).toContain("import dayjs from '../../vendor/dayjs.js'")
    expect(pageJs).not.toContain('definePageMeta')

    const counterJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/counter.js',
    )!.code
    expect(counterJs).toContain("import { debounce } from '../vendor/lodash-es.js'")

    const layoutJs = result.scripts.find(
      (s) => s.fileName === 'assets/js/components/layout.js',
    )!.code
    expect(layoutJs).toContain('export function initLayout(root)')

    // Check deeper nesting (depth 2 -> ../../../)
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
    expect(deepJs).toContain("import dayjs from '../../../vendor/dayjs.js'")
  })

  it('merges metaOverride onto static definePageMeta and passes overridden pageTitle to nested layouts with zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/layout.vue': `<script>
const { pageTitle = '默认标题', currentPath = '/' } = defineProps<{
  pageTitle?: string
  currentPath?: string
}>()
</script>
<template>
  <div class="shell" :data-path="currentPath">
    <header>{{ pageTitle }}</header>
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/docs/[slug].vue': `<script>
definePageMeta({
  title: '默认文档标题',
  description: '默认文档描述',
  lang: 'zh-CN',
  meta: {
    'og:site_name': 'Vue Static',
    author: 'Default',
  },
})
const { heading } = defineProps<{ heading: string }>()
</script>
<template>
  <article><h1>{{ heading }}</h1></article>
</template>`,
    })

    const result = await compilePage({
      entryFile: '/src/pages/docs/[slug].vue',
      props: { heading: '批量静态页面' },
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'docs/batch-paths',
      routePath: '/docs/batch-paths',
      metaOverride: {
        title: '批量静态页面 - 文档',
        meta: { author: 'Batch Paths', 'og:type': 'article' },
      },
      resolver,
    })

    expect(result.scripts).toHaveLength(0)
    expect(result.meta).toEqual({
      title: '批量静态页面 - 文档',
      description: '默认文档描述',
      lang: 'zh-CN',
      meta: {
        'og:site_name': 'Vue Static',
        author: 'Batch Paths',
        'og:type': 'article',
      },
    })
    expect(result.html).toContain('<header>批量静态页面 - 文档</header>')
    expect(result.html).toContain('data-path="/docs/batch-paths"')
    expect(result.html).toContain('<h1>批量静态页面</h1>')
  })

  it('emits shared styleFileName with stable scope ID and passes rootPrefix to nested layouts and pages', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/layout.vue': `<script>
const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <div class="root">
    <a class="home-link" :href="rootPrefix + 'index.html'">首页</a>
    <slot />
  </div>
</template>`,
      '/src/pages/docs/layout.vue': `<script>
const { rootPrefix = '../' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <section class="docs-shell">
    <a class="intro-link" :href="rootPrefix + 'docs/intro.html'">简介</a>
    <slot />
  </section>
</template>`,
      '/src/pages/docs/[slug].vue': `<script>
const { title, rootPrefix = './' } = defineProps<{ title: string; rootPrefix?: string }>()
</script>
<template>
  <article class="doc-body">
    <h1>{{ title }}</h1>
    <a class="back" :href="rootPrefix + 'index.html'">返回</a>
  </article>
</template>
<style scoped>
.doc-body {
  line-height: 1.7;
}
</style>`,
    })

    const pageA = await compilePage({
      entryFile: '/src/pages/docs/[slug].vue',
      props: { title: '快速上手' },
      layouts: ['/src/pages/layout.vue', '/src/pages/docs/layout.vue'],
      pagePrefix: 'docs/quick-start',
      routePath: '/docs/quick-start',
      styleFileName: 'components/docs-slug.css',
      rootPrefix: '../',
      resolver,
    })

    const pageB = await compilePage({
      entryFile: '/src/pages/docs/[slug].vue',
      props: { title: '深度指南' },
      layouts: ['/src/pages/layout.vue', '/src/pages/docs/layout.vue'],
      pagePrefix: 'docs/deep/guide',
      routePath: '/docs/deep/guide',
      styleFileName: 'components/docs-slug.css',
      rootPrefix: '../../',
      resolver,
    })

    expect(pageA.styles.map((s) => s.fileName)).toEqual(['components/docs-slug.css'])
    expect(pageB.styles.map((s) => s.fileName)).toEqual(['components/docs-slug.css'])
    expect(pageA.styles[0]!.code).toBe(pageB.styles[0]!.code)
    expect(pageA.styles[0]!.code).toContain('.doc-body[data-v-docs-slug]')
    expect(pageA.html).toContain('data-v-docs-slug')
    expect(pageA.html).not.toContain('data-v-[slug]')

    expect(pageA.html).toContain('href="../index.html"')
    expect(pageA.html).toContain('href="../docs/intro.html"')
    expect(pageB.html).toContain('href="../../index.html"')
    expect(pageB.html).toContain('href="../../docs/intro.html"')
  })
})
