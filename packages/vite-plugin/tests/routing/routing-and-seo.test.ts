import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { injectHtmlShell } from '../../../node/src/index.js'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('static routing, usePage(), href(), definePaths(), routes.d.ts, and SEO meta', () => {
  it('supports usePage(), href(), definePaths(), routes.d.ts, canonical, links, site, and metaDefaults', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Default</title>
  </head>
  <body></body>
</html>
`,
      'src/types/article.ts': `export interface ArticleProps {
  title: string
  body: string
}
export interface ArticleParams extends Record<string, string> {
  slug: string
}
`,
      'src/pages/layout.vue': `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
const { pageTitle = '' } = defineProps<{ pageTitle?: string }>()
const page = usePage()
</script>
<template>
  <nav>
    <a :href="href('/')" :class="{ active: page.pathname === '/' }">Home</a>
    <a :href="href('/blog/[slug]', { slug: 'hello' })" :class="{ active: page.pathname.startsWith('/blog/') }">Hello</a>
  </nav>
  <main :data-page-title="pageTitle" :data-meta-title="page.meta?.title" :data-meta-lang="page.meta?.lang"><slot /></main>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ title: 'Home', description: 'Welcome' })
</script>
<template><h1>Welcome</h1></template>
`,
      'src/pages/blog/[slug].paths.ts': `import { definePaths } from 'vite-plugin-vue-static'
import type { ArticleParams, ArticleProps } from '../../types/article'

export default definePaths<ArticleProps, ArticleParams>(async () => [
  { params: { slug: 'hello' }, props: { title: 'Hello Post', body: 'Hello Body' } },
  { params: { slug: 'world' }, props: { title: 'World Post', body: 'World Body' } },
])
`,
      'src/pages/blog/[slug].vue': `<script setup lang="ts">
import { definePageMeta, href, usePage } from 'vite-plugin-vue-static'
import type { ArticleProps } from '../../types/article'

const { title, body } = defineProps<ArticleProps>()
const page = usePage()
definePageMeta({
  title,
  canonical: page.url,
  links: [{ rel: 'alternate', hreflang: 'en', href: '/en/blog/' }],
})
</script>
<template>
  <article>
    <h1>{{ title }}</h1>
    <p>{{ body }}</p>
    <a :href="href('/')">Back</a>
  </article>
</template>
`,
    })

    await runBuild({
      root,
      base: '/site/',
      resolve: {
        alias: {
          'vite-plugin-vue-static': path.resolve(import.meta.dirname, '../../dist/index.js'),
        },
      },
      plugins: [
        vueStatic({
          cleanUrls: true,
          site: 'https://example.com',
          metaDefaults: { lang: 'zh-CN', titleTemplate: '%s - My Blog' },
          strictProps: true,
          navigation: false,
        }),
      ],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])

    const homeHtml = read(distDir, 'index.html')
    expect(homeHtml).toContain('<html lang="zh-CN">')
    expect(homeHtml).toContain('<title>Home - My Blog</title>')
    expect(homeHtml).toContain('data-page-title="Home - My Blog"')
    expect(homeHtml).toContain('data-meta-title="Home - My Blog"')
    expect(homeHtml).toContain('data-meta-lang="zh-CN"')
    expect(homeHtml).toContain('href="/site/"')
    expect(homeHtml).toContain('href="/site/blog/hello/"')

    const helloHtml = read(distDir, 'blog/hello/index.html')
    expect(helloHtml).toContain('<title>Hello Post - My Blog</title>')
    expect(helloHtml).toContain('data-page-title="Hello Post - My Blog"')
    expect(helloHtml).toContain('data-meta-title="Hello Post - My Blog"')
    expect(helloHtml).toContain('data-meta-lang="zh-CN"')
    expect(helloHtml).toContain(
      '<link rel="canonical" href="https://example.com/site/blog/hello/" />',
    )
    expect(helloHtml).toContain('<link rel="alternate" hreflang="en" href="/en/blog/" />')
    expect(helloHtml).toContain('class="active"')

    const routesDts = read(root, '.vue-static/routes.d.ts')
    expect(routesDts).toContain('"/": Record<never, never>')
    expect(routesDts).toContain('"/blog/[slug]": { "slug": string | number }')
    expect(routesDts).toContain('declare global')
    expect(routesDts).toContain('interface VueStaticRouteRegistry')
  })

  it('renders canonical and links in @vue-static-template/node injectHtmlShell', () => {
    const html = injectHtmlShell(
      '<!doctype html><html><head><link rel="canonical" href="https://old.example/" /></head><body></body></html>',
      {
        bodyHtml: '<h1>Hi</h1>',
        meta: {
          title: 'Doc',
          canonical: 'https://new.example/doc',
          links: [{ rel: 'alternate', hreflang: 'ja', href: '/ja/doc' }],
        },
      },
    )
    expect(html).toContain('<link rel="canonical" href="https://new.example/doc" />')
    expect(html).not.toContain('old.example')
    expect(html).toContain('<link rel="alternate" hreflang="ja" href="/ja/doc" />')
  })
})
