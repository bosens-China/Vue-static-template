import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })
const pluginDistEntry = path.resolve(import.meta.dirname, '../../dist/index.js')

afterEach(cleanup)

describe('i18n production build: SEO, alternates, hreflang dedup, locales: false, and single shared JS', () => {
  it('emits localized HTML with auto <html lang>, exact alternates, deduplicated hreflang, shared CSS, and single shared component JS', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="alternate" hreflang="en-US" href="https://example.com/shell-en" />
    <title>Site</title>
  </head>
  <body></body>
</html>
`,
      'src/i18n/ui.ts': `export function getThemeLabels(locale?: string) {
  if (locale === 'en') {
    return { toggle: 'Toggle theme EN_ONLY_SECRET', dark: 'Dark mode' }
  }
  return { toggle: '切换主题 ZH_ONLY_SECRET', dark: '深色模式' }
}
`,
      'src/components/ThemeToggle.vue': `<script setup lang="ts">
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { getThemeLabels } from '../i18n/ui'

const { locale } = usePage()
const labels = getThemeLabels(locale)
const dark = ref(false)
const ariaLabel = computed(() => (dark.value ? labels.dark : labels.toggle))
function toggle() {
  dark.value = !dark.value
}
</script>
<template>
  <button type="button" :aria-label="ariaLabel" @click="toggle">{{ ariaLabel }}</button>
</template>
`,
      'src/pages/layout.vue': `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import ThemeToggle from '../components/ThemeToggle.vue'

const page = usePage()
const nextLocale = page.locale === 'zh' ? 'en' : 'zh'
const switchHref = page.alternates?.[nextLocale] ?? href.locale(nextLocale, '/')
</script>
<template>
  <header>
    <a class="nav-home" :href="href('/')" :data-route="page.route">Home</a>
    <a class="nav-play" :href="href('/playground/')">Playground</a>
    <a class="lang-switch" :href="switchHref">{{ nextLocale }}</a>
    <ThemeToggle />
  </header>
  <main><slot /></main>
</template>
<style>
header { display: flex; gap: 1rem; }
</style>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { definePageMeta, usePage } from 'vite-plugin-vue-static'
const page = usePage()
definePageMeta({ title: page.locale === 'en' ? 'Home EN' : '首页 ZH' })
</script>
<template><h1>{{ page.locale }}</h1></template>
`,
      'src/pages/custom-hreflang.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({
  title: 'Custom Hreflang',
  links: [{ rel: 'alternate', hreflang: 'EN-US', href: 'https://custom.example.com/en-override' }],
})
</script>
<template><p>Custom</p></template>
`,
      'src/pages/playground/index.vue': `<script setup lang="ts">
import { definePageMeta, usePage } from 'vite-plugin-vue-static'
const page = usePage()
definePageMeta({ title: 'Playground', locales: false })
</script>
<template><p :data-locale="page.locale">Playground</p></template>
`,
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
const { title } = defineProps<{ title: string }>()
definePageMeta({ title })
</script>
<template><article>{{ title }}</article></template>
`,
      'src/pages/docs/[slug].paths.ts': `export default ({ locale }: { locale?: string }) => {
  if (locale === 'en') {
    return [{ params: { slug: 'intro' }, props: { title: 'Intro EN' } }]
  }
  return [
    { params: { slug: 'intro' }, props: { title: 'Intro ZH' } },
    { params: { slug: 'zh-only' }, props: { title: 'ZH Only' } },
  ]
}
`,
    })

    await runBuild({
      root,
      base: '/docs-site/',
      build: { minify: false },
      resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
      plugins: [
        vueStatic({
          site: 'https://example.com',
          hash: 'external',
          metaDefaults: { lang: 'ja' },
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          navigation: false,
        }),
      ],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files).toContain('index.html')
    expect(files).toContain('en/index.html')
    expect(files).toContain('docs/intro.html')
    expect(files).toContain('en/docs/intro.html')
    expect(files).toContain('docs/zh-only.html')
    expect(files).not.toContain('en/docs/zh-only.html')
    expect(files).toContain('playground/index.html')
    expect(files).not.toContain('en/playground/index.html')

    // Single shared layout.js and theme-toggle.js chunks, zero -2.js, zero full dictionary leak
    const compJsFiles = files.filter((f) => f.startsWith('assets/js/components/'))
    expect(compJsFiles).toEqual([
      'assets/js/components/layout.js',
      'assets/js/components/theme-toggle.js',
    ])
    for (const jsFile of compJsFiles) {
      const content = read(distDir, jsFile)
      expect(content).not.toContain('EN_ONLY_SECRET')
      expect(content).not.toContain('ZH_ONLY_SECRET')
    }

    // Shared common CSS across zh and en
    const commonCss = files.filter((f) => /^assets\/css\/common-[0-9a-f]+\.css$/.test(f))
    expect(commonCss).toHaveLength(1)

    // <html lang> takes priority over metaDefaults.lang ('ja')
    const zhHome = read(distDir, 'index.html')
    const enHome = read(distDir, 'en/index.html')
    expect(zhHome).toContain('<html lang="zh-CN">')
    expect(enHome).toContain('<html lang="en-US">')
    // Logical route + unlocalized playground link stays unprefixed even on /en/
    expect(enHome).toContain('data-route="/"')
    expect(enHome).toContain('href="/docs-site/playground/index.html" class="nav-play"')
    expect(enHome).toContain('href="/docs-site/index.html" class="lang-switch"')

    // Exact alternates + hreflang on translated vs untranslated doc
    const zhOnlyHtml = read(distDir, 'docs/zh-only.html')
    expect(zhOnlyHtml).toContain('href="/docs-site/en/index.html" class="lang-switch"')
    expect(zhOnlyHtml).toContain(
      'hreflang="zh-CN" href="https://example.com/docs-site/docs/zh-only.html"',
    )
    expect(zhOnlyHtml).toContain(
      'hreflang="x-default" href="https://example.com/docs-site/docs/zh-only.html"',
    )
    expect(zhOnlyHtml).not.toContain(
      'hreflang="en-US" href="https://example.com/docs-site/en/docs/zh-only.html"',
    )

    // Deduplicated hreflang: page-authored EN-US link wins over auto-injected & shell link (only 1 en-US)
    const customHtml = read(distDir, 'custom-hreflang.html')
    const enHreflangMatches = customHtml.match(/hreflang="en-us"/gi) ?? []
    expect(enHreflangMatches).toHaveLength(1)
    expect(customHtml).toContain('https://custom.example.com/en-override')
    expect(customHtml).not.toContain('https://example.com/shell-en')

    // Playground locales: false keeps defaultLocale and emits no auto hreflang
    const playgroundHtml = read(distDir, 'playground/index.html')
    expect(playgroundHtml).toContain('data-locale="zh"')
    expect(playgroundHtml).not.toContain('hreflang="zh-CN"')
    expect(playgroundHtml).not.toContain('hreflang="x-default"')
  })

  it('auto-falls back single-locale routes in href() and omits hreflang on locales: false and 404 pages', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html>
  <head><meta charset="UTF-8" /><title>Site</title></head>
  <body></body>
</html>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template>
  <nav :data-locale="page.locale">
    <a class="zh-only" :href="href('/zh-only')">ZH Only</a>
    <a class="en-only" :href="href('/en-only')">EN Only</a>
    <a class="api-index" :href="href('/api/')">API Index</a>
    <a class="api-item" :href="href('/api/[slug]', { slug: 'core' })">API Core</a>
    <a class="api-direct" :href="href('/api/core')">API Core Direct</a>
    <a class="doc-both" :href="href('/docs/[slug]', { slug: 'intro' })">Doc Intro</a>
    <a class="doc-zh" :href="href('/docs/[slug]', { slug: 'zh-only' })">Doc ZH Only</a>
  </nav>
</template>
`,
      'src/pages/404.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template><h1>404 {{ page.locale }}</h1></template>
`,
      'src/pages/playground.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ title: 'Playground', locales: false })
</script>
<template><p>Playground</p></template>
`,
      'src/pages/zh-only.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['zh'] })
</script>
<template><h1>ZH Only</h1></template>
`,
      'src/pages/en-only.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['en'] })
</script>
<template><h1>EN Only</h1></template>
`,
      'src/pages/api/index.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['zh'] })
</script>
<template><h1>API</h1></template>
`,
      'src/pages/api/[slug].vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
const { title } = defineProps<{ title: string }>()
definePageMeta({ title, locales: ['zh'] })
</script>
<template><h1>{{ title }}</h1></template>
`,
      'src/pages/api/[slug].paths.ts': `export default () => [{ params: { slug: 'core' }, props: { title: 'Core' } }]\n`,
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><h1>{{ title }}</h1></template>
`,
      'src/pages/docs/[slug].paths.ts': `export default ({ locale }: { locale?: string }) => {
  if (locale === 'en') {
    return [{ params: { slug: 'intro' }, props: { title: 'Intro EN' } }]
  }
  return [
    { params: { slug: 'intro' }, props: { title: 'Intro ZH' } },
    { params: { slug: 'zh-only' }, props: { title: 'ZH Only' } },
  ]
}
`,
    })

    await runBuild({
      root,
      base: '/app/',
      resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
      plugins: [
        vueStatic({
          site: 'https://example.com',
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          navigation: false,
        }),
      ],
    })

    const distDir = path.join(root, 'dist')
    const enHome = read(distDir, 'en/index.html')
    const zhHome = read(distDir, 'index.html')

    // On /en/, single-locale zh routes auto-fallback to unprefixed zh URLs
    expect(enHome).toContain('href="/app/zh-only.html" class="zh-only"')
    expect(enHome).toContain('href="/app/en/en-only.html" class="en-only"')
    expect(enHome).toContain('href="/app/api/index.html" class="api-index"')
    expect(enHome).toContain('href="/app/api/core.html" class="api-item"')
    expect(enHome).toContain('href="/app/api/core.html" class="api-direct"')
    expect(enHome).toContain('href="/app/en/docs/intro.html" class="doc-both"')
    expect(enHome).toContain('href="/app/docs/zh-only.html" class="doc-zh"')

    // On / (zh), en-only route auto-falls back to /en/
    expect(zhHome).toContain('href="/app/en/en-only.html" class="en-only"')

    // hreflang is emitted on normal pages, but omitted on locales: false and 404 pages
    expect(zhHome).toContain('rel="alternate" hreflang="en-US"')
    expect(read(distDir, 'playground.html')).not.toContain('hreflang=')
    expect(read(distDir, '404.html')).not.toContain('hreflang=')
    expect(read(distDir, 'en/404.html')).not.toContain('hreflang=')
  })
})
