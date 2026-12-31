import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })
const pluginDistEntry = path.resolve(import.meta.dirname, '../../dist/index.js')

afterEach(cleanup)

describe('auto <link rel="canonical"> emission when site is configured', () => {
  it('emits normalized canonical links on single-locale non-404 routes, respects explicit overrides, and omits when site is unset', async () => {
    const files: Record<string, string> = {
      'index.html': `<!doctype html><html><head><link rel="canonical" href="https://stale.example/" /><title>Site</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><h1>Home</h1></template>`,
      'src/pages/guide.vue': `<template><h1>Guide</h1></template>`,
      'src/pages/docs/index.vue': `<template><h1>Docs</h1></template>`,
      'src/pages/override.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ canonical: 'https://custom.example/canonical-page' })
</script>
<template><h1>Override</h1></template>`,
      'src/pages/link-override.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ links: [{ rel: 'canonical', href: 'https://custom.example/via-links' }] })
</script>
<template><h1>Link Override</h1></template>`,
      'src/pages/404.vue': `<template><h1>Not Found</h1></template>`,
    }

    const withSiteRoot = createTempProject(files)
    await runBuild({
      root: withSiteRoot,
      base: '/docs/',
      resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
      plugins: [vueStatic({ site: 'https://example.com/', navigation: false })],
    })

    const dist = path.join(withSiteRoot, 'dist')
    const countCanonical = (html: string) => (html.match(/rel="canonical"/g) ?? []).length

    const homeHtml = read(dist, 'index.html')
    expect(countCanonical(homeHtml)).toBe(1)
    expect(homeHtml).toContain('<link rel="canonical" href="https://example.com/docs/"/>')

    const guideHtml = read(dist, 'guide.html')
    expect(countCanonical(guideHtml)).toBe(1)
    expect(guideHtml).toContain(
      '<link rel="canonical" href="https://example.com/docs/guide.html"/>',
    )

    const docsHtml = read(dist, 'docs/index.html')
    expect(countCanonical(docsHtml)).toBe(1)
    expect(docsHtml).toContain('<link rel="canonical" href="https://example.com/docs/docs/"/>')

    const overrideHtml = read(dist, 'override.html')
    expect(countCanonical(overrideHtml)).toBe(1)
    expect(overrideHtml).toContain(
      '<link rel="canonical" href="https://custom.example/canonical-page"/>',
    )

    const linkOverrideHtml = read(dist, 'link-override.html')
    expect(linkOverrideHtml).toContain(
      '<link rel="canonical" href="https://custom.example/via-links"/>',
    )
    expect(linkOverrideHtml).not.toContain('https://example.com/docs/link-override.html')

    const notFoundHtml = read(dist, '404.html')
    expect(notFoundHtml).not.toContain('https://example.com/docs/404.html')

    // Without site option, no auto canonical is emitted
    const noSiteRoot = createTempProject({
      'index.html': `<!doctype html><html><head><title>No Site</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><h1>Home</h1></template>`,
      'src/pages/guide.vue': `<template><h1>Guide</h1></template>`,
    })
    await runBuild({
      root: noSiteRoot,
      plugins: [vueStatic({ navigation: false })],
    })
    expect(read(path.join(noSiteRoot, 'dist'), 'index.html')).not.toContain('rel="canonical"')
    expect(read(path.join(noSiteRoot, 'dist'), 'guide.html')).not.toContain('rel="canonical"')
  })

  it('emits localized canonical links matching hreflang across zh/en routes and excludes 404/en/404', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><meta charset="UTF-8" /><title>i18n</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><h1>Home</h1></template>`,
      'src/pages/guide.vue': `<template><h1>Guide</h1></template>`,
      'src/pages/playground/index.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: false })
</script>
<template><h1>Playground</h1></template>`,
      'src/pages/404.vue': `<template><h1>404</h1></template>`,
    })

    await runBuild({
      root,
      base: '/Vue-static-template/',
      resolve: { alias: { 'vite-plugin-vue-static': pluginDistEntry } },
      plugins: [
        vueStatic({
          site: 'https://bosens-china.github.io/Vue-static-template',
          i18n: {
            defaultLocale: 'zh',
            locales: ['zh', 'en'],
            htmlLangs: { zh: 'zh-CN', en: 'en-US' },
          },
          navigation: false,
        }),
      ],
    })

    const dist = path.join(root, 'dist')
    expect(read(dist, 'index.html')).toContain(
      '<link rel="canonical" href="https://bosens-china.github.io/Vue-static-template/"/>',
    )
    expect(read(dist, 'en/index.html')).toContain(
      '<link rel="canonical" href="https://bosens-china.github.io/Vue-static-template/en/"/>',
    )
    expect(read(dist, 'guide.html')).toContain(
      '<link rel="canonical" href="https://bosens-china.github.io/Vue-static-template/guide.html"/>',
    )
    expect(read(dist, 'en/guide.html')).toContain(
      '<link rel="canonical" href="https://bosens-china.github.io/Vue-static-template/en/guide.html"/>',
    )
    // locales: false page still receives canonical (no double slashes)
    expect(read(dist, 'playground/index.html')).toContain(
      '<link rel="canonical" href="https://bosens-china.github.io/Vue-static-template/playground/"/>',
    )
    // 404 routes in both locales receive zero canonical links
    expect(read(dist, '404.html')).not.toContain('rel="canonical"')
    expect(read(dist, 'en/404.html')).not.toContain('rel="canonical"')
  })
})
