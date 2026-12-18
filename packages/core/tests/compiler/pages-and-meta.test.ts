import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('definePageMeta, metaOverride, styleFileName, and rootPrefix', () => {
  it('parses static definePageMeta and keeps pure static pages at zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/index.vue': `<script setup lang="ts">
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

  it('rejects non-static expressions in definePageMeta with clear English error', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/bad.vue': `<script setup lang="ts">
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
      const msg = (err as VueStaticCompileError).diagnostic.message
      expect(msg).toContain('static string literal')
      expect(/[\u4e00-\u9fa5]/.test(msg)).toBe(false)
    }
  })

  it('merges metaOverride onto static definePageMeta and passes overridden pageTitle to nested layouts with zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/layout.vue': `<script setup lang="ts">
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
      '/src/pages/docs/[slug].vue': `<script setup lang="ts">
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
      '/src/pages/layout.vue': `<script setup lang="ts">
const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <div class="root">
    <a class="home-link" :href="rootPrefix + 'index.html'">首页</a>
    <slot />
  </div>
</template>`,
      '/src/pages/docs/layout.vue': `<script setup lang="ts">
const { rootPrefix = '../' } = defineProps<{ rootPrefix?: string }>()
</script>
<template>
  <section class="docs-shell">
    <a class="intro-link" :href="rootPrefix + 'docs/intro.html'">简介</a>
    <slot />
  </section>
</template>`,
      '/src/pages/docs/[slug].vue': `<script setup lang="ts">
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
