import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { markdown } from '../../../markdown/dist/index.js'
import { checkSite, vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

const testAliases = {
  'vite-plugin-vue-static': path.resolve(import.meta.dirname, '../../dist/index.js'),
  '@vue-static-template/markdown/content': path.resolve(
    import.meta.dirname,
    '../../../markdown/dist/content.js',
  ),
  '@vue-static-template/markdown': path.resolve(
    import.meta.dirname,
    '../../../markdown/dist/index.js',
  ),
}

afterEach(cleanup)

describe('@vue-static-template/markdown Vite SSG, check --full, and dev HMR', () => {
  it('builds a standalone single index.md with 0 CSS and 0 JS', async () => {
    const root = createTempProject({
      'src/pages/index.md': `# Hello World

这是我的第一个网站。

- 关于我
- 我的项目
`,
    })

    await runBuild({
      root,
      resolve: { alias: testAliases },
      plugins: [vueStatic({ extensions: [markdown()], navigation: false })],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files.filter((f) => f.endsWith('.css'))).toEqual([])
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])

    const html = read(distDir, 'index.html')
    expect(html).toContain('<title>Hello World</title>')
    expect(html).toContain('这是我的第一个网站。')
  })

  it('supports nested layout.vue with usePage().frontmatter, layout: false, literal Vue syntax, assets, links, and getPages()', async () => {
    const root = createTempProject({
      'src/pages/layout.vue': `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template>
  <header class="site-head"><a :href="href('/')">Home</a><span>{{ page.pathname }}</span></header>
  <main><slot /></main>
</template>
<style>.site-head { display: flex; gap: 8px; }</style>
`,
      'src/pages/blog/layout.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage<{ title?: string; author?: string; date?: string; tags?: string[] }>()
</script>
<template>
  <article class="prose">
    <h1 class="fm-title">{{ page.frontmatter.title }}</h1>
    <span class="fm-author">{{ page.frontmatter.author }}</span>
    <time>{{ page.frontmatter.date }}</time>
    <div class="tags"><span v-for="t in (page.frontmatter.tags || [])" :key="t">{{ t }}</span></div>
    <slot />
  </article>
</template>
<style>.prose { max-width: 720px; }</style>
`,
      'src/data/articles.ts': `import { getPages } from '@vue-static-template/markdown/content'
export default await getPages('/blog/**/*.md')
`,
      'src/pages/index.vue': `<script setup lang="ts">
import articles from '@/data/articles'
</script>
<template>
  <ul>
    <li v-for="a in articles" :key="a.path"><a :href="a.path">{{ a.frontmatter.title || a.slug }}</a></li>
  </ul>
</template>
`,
      'src/pages/blog/logo.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>`,
      'src/pages/blog/vue.md': `---
title: Vue 的响应式原理
author: 杨柳
date: 2026-12-21
tags:
  - Vue
  - SSG
---

## 什么是 ref

正文中的 {{ count }} 和 <div v-if="secret">@click="count++"</div> 应按字面保留。

![Logo](./logo.svg)

查看下一篇：[React](./react.md#hooks)。

\`\`\`vue
<button @click="count++">{{ count }}</button>
\`\`\`
`,
      'src/pages/blog/react.md': `---
title: React 对比
---

## Hooks

Compare ideas.
`,
      'src/pages/blog/standalone.md': `---
title: Standalone Page
layout: false
---

# No Layout Here
`,
    })

    const plugin = vueStatic({
      extensions: [markdown()],
      cleanUrls: true,
      metaDefaults: { titleTemplate: '%s - Blog' },
      navigation: false,
    })

    await runBuild({
      root,
      build: { assetsInlineLimit: 0 },
      resolve: { alias: { ...testAliases, '@': path.join(root, 'src') } },
      plugins: [plugin],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    expect(files.some((f) => f.startsWith('assets/images/') && f.endsWith('.svg'))).toBe(true)

    const vueHtml = read(distDir, 'blog/vue/index.html')
    expect(vueHtml).toContain('<title>Vue 的响应式原理 - Blog</title>')
    expect(vueHtml).toContain('class="fm-title">Vue 的响应式原理</h1>')
    expect(vueHtml).toContain('class="fm-author">杨柳</span>')
    expect(vueHtml).toContain('2026-12-21')
    expect(vueHtml).toContain('{{ count }}')
    expect(vueHtml).toContain('v-if="secret"')
    expect(vueHtml).toContain('@click="count++"')
    expect(vueHtml).toContain('href="../../blog/react/#hooks"')

    const standaloneHtml = read(distDir, 'blog/standalone/index.html')
    expect(standaloneHtml).not.toContain('site-head')
    expect(standaloneHtml).not.toContain('prose')
    expect(standaloneHtml).toContain('No Layout Here')
    expect(standaloneHtml).not.toContain('<link rel="stylesheet"')

    const vueCssLinks = vueHtml.match(/<link rel="stylesheet"[^>]*>/g) ?? []
    expect(vueCssLinks.length).toBeGreaterThan(0)
    expect(vueCssLinks.length).toBeLessThanOrEqual(2)

    const homeHtml = read(distDir, 'index.html')
    expect(homeHtml).toContain('Vue 的响应式原理')
    expect(homeHtml).toContain('React 对比')

    fs.writeFileSync(
      path.join(root, 'vite.config.mts'),
      `import path from 'node:path'
import { vueStatic } from ${JSON.stringify(testAliases['vite-plugin-vue-static'])}
import { markdown } from ${JSON.stringify(testAliases['@vue-static-template/markdown'])}

export default {
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      'vite-plugin-vue-static': ${JSON.stringify(testAliases['vite-plugin-vue-static'])},
      '@vue-static-template/markdown/content': ${JSON.stringify(testAliases['@vue-static-template/markdown/content'])},
      '@vue-static-template/markdown': ${JSON.stringify(testAliases['@vue-static-template/markdown'])},
    },
  },
  plugins: [vueStatic({ extensions: [markdown()], cleanUrls: true })],
}
`,
      'utf-8',
    )

    const checkRes = await checkSite({
      root,
      full: true,
    })
    expect(checkRes.diagnostics).toEqual([])
    expect(checkRes.ok).toBe(true)
    expect(checkRes.errorCount).toBe(0)
  })

  it('reports ROUTE_CONFLICT when foo.md and foo.vue coexist', async () => {
    const root = createTempProject({
      'src/pages/about.md': '# About MD',
      'src/pages/about.vue': '<template><h1>About Vue</h1></template>',
    })

    const checkRes = await checkSite({
      root,
      configFile: false,
      pluginOptions: { extensions: [markdown()] },
    })
    expect(checkRes.ok).toBe(false)
    expect(checkRes.diagnostics.some((d) => d.code === 'ROUTE_CONFLICT')).toBe(true)

    await expect(
      runBuild({
        root,
        resolve: { alias: testAliases },
        plugins: [vueStatic({ extensions: [markdown()], navigation: false })],
      }),
    ).rejects.toThrow(/ROUTE_CONFLICT/)
  })

  it('updates Markdown page and getPages() listing on file edit in dev server', async () => {
    const root = createTempProject({
      'src/data/articles.ts': `import { getPages } from '@vue-static-template/markdown/content'
export default await getPages('/blog/**/*.md')
`,
      'src/pages/index.vue': `<script setup lang="ts">
import articles from '@/data/articles'
</script>
<template><ul><li v-for="a in articles" :key="a.path">{{ a.frontmatter.title }}</li></ul></template>
`,
      'src/pages/blog/post.md': `---\ntitle: First Title\n---\n\nInitial body.\n`,
    })

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: { usePolling: false } },
      resolve: { alias: { ...testAliases, '@': path.join(root, 'src') } },
      plugins: [vueStatic({ extensions: [markdown()], navigation: false })],
    })

    try {
      const firstHome = await server.transformIndexHtml(
        '/',
        '<!doctype html><html><head></head><body></body></html>',
        '/',
      )
      expect(firstHome).toContain('First Title')

      const postFile = path.join(root, 'src/pages/blog/post.md')
      fs.writeFileSync(postFile, `---\ntitle: Updated Title\n---\n\nUpdated body.\n`, 'utf-8')
      const plugin = server.config.plugins.find((p) => p.name === 'vite-plugin-vue-static')
      if (plugin && typeof plugin.handleHotUpdate === 'function') {
        await (plugin.handleHotUpdate as (ctx: unknown) => unknown)({
          file: postFile,
          server,
          modules: [],
          timestamp: Date.now(),
          read: async () => fs.readFileSync(postFile, 'utf-8'),
        })
      }

      const secondHome = await server.transformIndexHtml(
        '/',
        '<!doctype html><html><head></head><body></body></html>',
        '/',
      )
      expect(secondHome).toContain('Updated Title')

      const secondPost = await server.transformIndexHtml(
        '/blog/post.html',
        '<!doctype html><html><head></head><body></body></html>',
        '/blog/post.html',
      )
      expect(secondPost).toContain('Updated body.')
    } finally {
      await server.close()
    }
  })

  it('isolates getPages() in dev HMR loadModule when another site calls configure()', async () => {
    const rootA = createTempProject({
      'src/data/articles.ts': `import { getPages } from '@vue-static-template/markdown/content'
export default await getPages('/blog/**/*.md')
`,
      'src/pages/index.vue': `<script setup lang="ts">
import articles from '@/data/articles'
</script>
<template><ul><li v-for="a in articles" :key="a.path">{{ a.frontmatter.title }}</li></ul></template>
`,
      'src/pages/blog/a.md': `---\ntitle: Site A Initial\n---\n\nBody A.\n`,
    })
    const rootB = createTempProject({
      'src/pages/blog/b.md': `---\ntitle: Site B Only\n---\n\nBody B.\n`,
    })

    const server = await createServer({
      root: rootA,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: { usePolling: false } },
      resolve: { alias: { ...testAliases, '@': path.join(rootA, 'src') } },
      plugins: [vueStatic({ extensions: [markdown()], navigation: false })],
    })

    try {
      const initial = await server.transformIndexHtml(
        '/',
        '<!doctype html><html><head></head><body></body></html>',
        '/',
      )
      expect(initial).toContain('Site A Initial')

      markdown().configure?.({
        root: rootB,
        pagesDir: 'src/pages',
        cleanUrls: true,
        explicitBase: '/b/',
      })

      const postFile = path.join(rootA, 'src/pages/blog/a.md')
      fs.writeFileSync(postFile, `---\ntitle: Site A Updated\n---\n\nBody A updated.\n`, 'utf-8')
      const plugin = server.config.plugins.find((p) => p.name === 'vite-plugin-vue-static')
      if (plugin && typeof plugin.handleHotUpdate === 'function') {
        await (plugin.handleHotUpdate as (ctx: unknown) => unknown)({
          file: postFile,
          server,
          modules: [],
          timestamp: Date.now(),
          read: async () => fs.readFileSync(postFile, 'utf-8'),
        })
      }

      const after = await server.transformIndexHtml(
        '/',
        '<!doctype html><html><head></head><body></body></html>',
        '/',
      )
      expect(after).toContain('Site A Updated')
      expect(after).not.toContain('Site B Only')
    } finally {
      await server.close()
    }
  })
})
