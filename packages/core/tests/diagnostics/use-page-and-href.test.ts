import { describe, expect, it } from 'vitest'
import {
  buildBrowserHrefHelperCode,
  compilePage,
  nodeRuntime,
  resolvePageHref,
} from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

describe('usePage() and href() compile-time routing primitives', () => {
  it('resolves href() across cleanUrls, rootPrefix depth, explicit base, index routes, params, query, and hash', () => {
    const indexRoutes = new Set(['/playground'])

    expect(resolvePageHref('/', undefined, { rootPrefix: './', cleanUrls: false })).toBe(
      './index.html',
    )
    expect(resolvePageHref('/', undefined, { rootPrefix: './', cleanUrls: true })).toBe('./')
    expect(
      resolvePageHref(
        '/blog/[slug]',
        { slug: 'hello world' },
        { rootPrefix: '../', cleanUrls: false },
      ),
    ).toBe('../blog/hello%20world.html')
    expect(
      resolvePageHref(
        '/blog/[slug]#intro',
        { slug: 'vue' },
        { rootPrefix: '../../', cleanUrls: true },
      ),
    ).toBe('../../blog/vue/#intro')
    expect(
      resolvePageHref(
        '/blog/[slug]?tab=code#top',
        { slug: 'vue' },
        { rootPrefix: '/docs/', cleanUrls: true },
      ),
    ).toBe('/docs/blog/vue/?tab=code#top')
    expect(
      resolvePageHref('/playground', undefined, {
        rootPrefix: '../',
        cleanUrls: false,
        indexRoutes,
      }),
    ).toBe('../playground/index.html')
    expect(
      resolvePageHref('/playground', undefined, {
        rootPrefix: '../',
        cleanUrls: true,
        indexRoutes,
      }),
    ).toBe('../playground/')
    expect(() => resolvePageHref('/blog/[slug]', {})).toThrow(/Missing required route parameter/)
  })

  it('folds static usePage() and href() at compile time with 0 B client JS', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/blog/vue.vue',
      routePath: '/blog/vue',
      rootPrefix: '../',
      cleanUrls: true,
      pageContext: {
        pathname: '/blog/vue/',
        route: '/blog/[slug]',
        params: { slug: 'vue' },
        rootPrefix: '../',
        base: '/',
        site: 'https://example.com',
        url: 'https://example.com/blog/vue/',
        frontmatter: { title: 'Vue Static', author: 'Yang Liu' },
      },
      layouts: ['/src/pages/layout.vue'],
      resolver: createMemoryResolver({
        '/src/pages/layout.vue': `<script setup lang="ts">
import { href, usePage } from '@vue-static-template/core'
const page = usePage<{ title?: string; author?: string }>()
</script>
<template>
  <nav>
    <a :href="href('/')" :class="{ active: page.pathname === '/' }">Home</a>
    <a :href="href('/blog/[slug]', { slug: page.params.slug })" :class="{ active: page.pathname.startsWith('/blog/') }">{{ page.frontmatter.title }}</a>
    <span>{{ page.frontmatter.author }}</span>
  </nav>
  <main><slot /></main>
</template>`,
        '/src/pages/blog/vue.vue': `<script setup lang="ts">
import { definePageMeta, usePage } from '@vue-static-template/core'
const page = usePage()
definePageMeta({
  title: 'Vue Guide',
  canonical: page.url,
  links: [{ rel: 'alternate', hreflang: 'en', href: '/en/blog/vue/' }],
})
</script>
<template><article><h1>{{ page.params.slug }}</h1></article></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.scripts).toEqual([])
    expect(result.npmImports).toEqual([])
    expect(result.html).toContain('href="../"')
    expect(result.html).toContain('href="../blog/vue/"')
    expect(result.html).toContain('class="active"')
    expect(result.html).toContain('Vue Static')
    expect(result.html).toContain('Yang Liu')
    expect(result.meta?.canonical).toBe('https://example.com/blog/vue/')
    expect(result.meta?.links).toEqual([
      { rel: 'alternate', hreflang: 'en', href: '/en/blog/vue/' },
    ])
  })

  it('supports dynamic href() inside reactive expressions in browser JS', async () => {
    const { doc, pageResult } = await mountCompiledPage({
      '/src/pages/index.vue': `<script setup lang="ts">
import { computed, href, ref } from '@vue-static-template/core'
const slug = ref('alpha')
const target = computed(() => href('/blog/[slug]', { slug: slug.value }))
function next() {
  slug.value = 'beta'
}
</script>
<template>
  <a class="link" :href="target">Go</a>
  <button class="btn" @click="next">Next</button>
</template>`,
    })

    expect(pageResult.npmImports).toEqual([])
    expect(doc.querySelector('.link')!.getAttribute('href')).toBe('./blog/alpha.html')
    doc.querySelector('.btn')!.click()
    expect(doc.querySelector('.link')!.getAttribute('href')).toBe('./blog/beta.html')
  })

  it('handles dotted dynamic params, slug="404", and missing param throws identically in resolvePageHref and browser helper', () => {
    const opts = { rootPrefix: './', cleanUrls: false }
    const cleanOpts = { rootPrefix: './', cleanUrls: true }
    const makeBrowserHref = (o: typeof opts) =>
      new Function(`${buildBrowserHrefHelperCode('href', o)}; return href;`)() as (
        t: string,
        p?: Record<string, string | number>,
      ) => string

    const browserHref = makeBrowserHref(opts)
    const browserCleanHref = makeBrowserHref(cleanOpts)

    for (const [pattern, params, expected, expectedClean] of [
      ['/releases/[tag]', { tag: 'v0.12.0' }, './releases/v0.12.0.html', './releases/v0.12.0/'],
      ['/docs/[slug]', { slug: 'node.js' }, './docs/node.js.html', './docs/node.js/'],
      ['/[slug]', { slug: '404' }, './404.html', './404/'],
      ['/404', undefined, './404.html', './404.html'],
    ] as const) {
      expect(resolvePageHref(pattern, params, opts)).toBe(expected)
      expect(browserHref(pattern, params)).toBe(expected)
      expect(resolvePageHref(pattern, params, cleanOpts)).toBe(expectedClean)
      expect(browserCleanHref(pattern, params)).toBe(expectedClean)
    }

    expect(() => browserHref('/blog/[slug]', {})).toThrow(/Missing required route parameter/)
    expect(() => browserHref('/blog/[slug]', { slug: '' })).toThrow(
      /Missing required route parameter/,
    )
  })

  it('binds usePage() and href() inside stateless inline children in dynamic v-if/v-for', async () => {
    const pageResult = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: '../',
      pageContext: {
        pathname: '/docs/guide/',
        route: '/docs/[slug]',
        params: { slug: 'guide' },
        rootPrefix: '../',
        base: '/',
        frontmatter: {},
      },
      resolver: createMemoryResolver({
        '/src/components/NavChip.vue': `<script setup lang="ts">
import { href, usePage } from '@vue-static-template/core'
const { slug } = defineProps<{ slug: string }>()
const page = usePage()
const homeUrl = href('/')
</script>
<template>
  <a class="chip" :class="{ active: page.params.slug === slug }" :data-home="homeUrl" :href="'#' + slug">{{ slug }}</a>
</template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import NavChip from '../components/NavChip.vue'
const show = ref(true)
const items = ref(['intro', 'guide'])
</script>
<template>
  <div v-if="show"><NavChip v-for="s in items" :key="s" :slug="s" /></div>
</template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(pageResult.html).toContain('data-home="../index.html"')
    expect(pageResult.html).toContain('class="chip active"')
    expect(pageResult.scripts.length).toBeGreaterThan(0)
    expect(pageResult.scripts.every((s) => !s.code.includes('page.params'))).toBe(true)
    expect(pageResult.scripts.some((s) => s.code.includes('../index.html'))).toBe(true)
  })

  it('keeps literal Vue mustache and directive syntax intact in compilePage({ rawHtml })', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/docs/raw.md',
      rawHtml: '<pre><code>{{ count + 1 }}</code></pre><div v-if="secret">literal</div>',
      layouts: ['/src/pages/layout.vue'],
      resolver: createMemoryResolver({
        '/src/pages/layout.vue': `<template><main><slot /></main></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.scripts).toEqual([])
    expect(result.html).toContain('{{ count + 1 }}')
    expect(result.html).toContain('v-if="secret"')
  })

  it('does not inject a shadowed href helper when a child defines an href prop', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/ActionLink.vue': `<script setup lang="ts">
const { href, label } = defineProps<{ href: string; label: string }>()
</script>
<template><a :href="href">{{ label }}</a></template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import ActionLink from '../components/ActionLink.vue'
const url = ref('/next')
</script>
<template><ActionLink :href="url" label="Next" /></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    const childScript = result.scripts.find((s) => s.code.includes('ActionLink'))
    if (childScript) {
      expect(childScript.code).not.toContain('function href(')
    }
  })

  it('keeps prop-derived href() consts symbolic in stateless inline children inside dynamic blocks', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      cleanUrls: true,
      resolver: createMemoryResolver({
        '/src/components/PostLink.vue': `<script setup lang="ts">
import { href } from '@vue-static-template/core'
const { slug } = defineProps<{ slug: string }>()
const url = href('/blog/[slug]', { slug })
</script>
<template><a class="post-link" :href="url">{{ slug }}</a></template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import PostLink from '../components/PostLink.vue'
const show = ref(true)
const items = ref(['intro', 'guide'])
</script>
<template>
  <div v-if="show"><PostLink v-for="s in items" :key="s" :slug="s" /></div>
</template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.html).toContain('href="./blog/intro/"')
    expect(result.html).toContain('href="./blog/guide/"')
    expect(result.scripts.some((s) => s.code.includes('function href('))).toBe(true)
    expect(result.scripts.every((s) => !s.code.includes('ReferenceError'))).toBe(true)
  })

  it('erases const page = usePage() as PageContext with 0 B client JS', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      rootPrefix: './',
      pageContext: {
        pathname: '/about/',
        route: '/about',
        params: {},
        rootPrefix: './',
        base: '/',
        frontmatter: {},
      },
      resolver: createMemoryResolver({
        '/src/pages/index.vue': `<script setup lang="ts">
import { usePage, type PageContext } from '@vue-static-template/core'
const page = usePage() as PageContext
</script>
<template><p>{{ page.pathname }}</p></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.html).toContain('<p>/about/</p>')
    expect(result.scripts).toEqual([])
  })
})
