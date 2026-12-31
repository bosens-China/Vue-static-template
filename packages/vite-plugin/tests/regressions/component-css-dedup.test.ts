import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { planSiteCssBuckets } from '../../src/assets/css/buckets.js'
import { buildPageCssSegments } from '../../src/assets/css/segments.js'
import { resolveDevComponentStyleVariants } from '../../src/assets/helpers/component-styles.js'
import { vueStatic } from '../../src/index.js'
import type { CachedPageCompilation } from '../../src/types.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(cleanup)

function createCrossDirDemoProject() {
  return createTempProject({
    'index.html': `<!doctype html><html><head><title>Dedup Test</title></head><body></body></html>`,
    'src/components/SharedBadge.vue': `<template><span class="shared-badge">Shared</span></template>
<style scoped>.shared-badge { border-radius: 4px; }</style>`,
    'src/components/card/demos/basic.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function increment() {
  count.value += 1
}
</script>
<template>
  <div class="demo-box">
    <button @click="increment">Card {{ count }}</button>
  </div>
</template>
<style scoped>
.demo-box { color: rgb(220, 38, 38); }
</style>`,
    'src/components/select/demos/basic.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const label = ref('opt-a')
function selectNext() {
  label.value = 'opt-b'
}
</script>
<template>
  <div class="demo-box">
    <button @click="selectNext">Select {{ label }}</button>
  </div>
</template>
<style scoped>
.demo-box { color: rgb(37, 99, 235); }
</style>`,
    'src/pages/index.vue': `<script setup lang="ts">
import SharedBadge from '../components/SharedBadge.vue'
</script>
<template><main><SharedBadge /></main></template>`,
    'src/pages/card.vue': `<script setup lang="ts">
import SharedBadge from '../components/SharedBadge.vue'
import Basic from '../components/card/demos/basic.vue'
</script>
<template><main><SharedBadge /><Basic /></main></template>`,
    'src/pages/select.vue': `<script setup lang="ts">
import SharedBadge from '../components/SharedBadge.vue'
import Basic from '../components/select/demos/basic.vue'
</script>
<template><main><SharedBadge /><Basic /></main></template>`,
  })
}

function extractCssHrefs(html: string): string[] {
  const hrefs: string[] = []
  for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)) {
    if (m[1]) hrefs.push(m[1])
  }
  return hrefs
}

describe('cross-directory same-basename component CSS & scope deduplication (V041-02)', () => {
  it('emits distinct deterministic CSS, JS, and data-v-* across pages in vite build while keeping non-colliding names clean', async () => {
    const root = createCrossDirDemoProject()
    const outDir = createTempDir('vst-css-dedup-build-')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, cssMinify: false, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    // SharedBadge + transitions are lifted into common-[hash].css across all 3 pages
    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    expect(commonFile).toBeDefined()
    expect(read(outDir, commonFile!)).toContain('.shared-badge[data-v-shared-badge]')
    expect(files.some((f) => f.startsWith('assets/css/components/'))).toBe(false)

    // Colliding basic.vue files in card/demos/ and select/demos/ get readable path-derived JS & distinct page CSS
    expect(files).toContain('assets/js/components/card-demos-basic.js')
    expect(files).toContain('assets/js/components/select-demos-basic.js')
    expect(files).not.toContain('assets/js/components/basic.js')
    expect(files).toContain('assets/css/pages/card.css')
    expect(files).toContain('assets/css/pages/select.css')
    expect(files).not.toContain('assets/css/pages/index.css')

    const cardHtml = read(outDir, 'card.html')
    const selectHtml = read(outDir, 'select.html')
    expect(cardHtml).toContain('data-v-shared-badge')
    expect(selectHtml).toContain('data-v-shared-badge')

    const cardCssHref = extractCssHrefs(cardHtml).find((h) => h.endsWith('/pages/card.css'))!
    const selectCssHref = extractCssHrefs(selectHtml).find((h) => h.endsWith('/pages/select.css'))!
    expect(cardCssHref).toBeTruthy()
    expect(selectCssHref).toBeTruthy()
    expect(cardCssHref).not.toBe(selectCssHref)

    const cardCss = read(outDir, cardCssHref.replace(/^\.\//, ''))
    const selectCss = read(outDir, selectCssHref.replace(/^\.\//, ''))

    expect(cardCss).toContain('rgb(220, 38, 38)')
    expect(cardCss).not.toContain('rgb(37, 99, 235)')
    expect(selectCss).toContain('rgb(37, 99, 235)')
    expect(selectCss).not.toContain('rgb(220, 38, 38)')

    const cardScope = cardCss.match(/\[(data-v-card-demos-basic)\]/)?.[1]
    const selectScope = selectCss.match(/\[(data-v-select-demos-basic)\]/)?.[1]
    expect(cardScope).toBe('data-v-card-demos-basic')
    expect(selectScope).toBe('data-v-select-demos-basic')
    expect(cardHtml).toContain(cardScope!)
    expect(selectHtml).toContain(selectScope!)
  })

  it('produces identical component identities regardless of intra-page import order across pages', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Order Independence</title></head><body></body></html>`,
      'src/components/alpha/basic.vue': `<template><div class="a">Alpha</div></template><style scoped>.a { color: #111111; }</style>`,
      'src/components/beta/basic.vue': `<template><div class="b">Beta</div></template><style scoped>.b { color: #222222; }</style>`,
      'src/pages/index.vue': `<script setup lang="ts">
import AlphaBasic from '../components/alpha/basic.vue'
import BetaBasic from '../components/beta/basic.vue'
</script>
<template><main><AlphaBasic /><BetaBasic /></main></template>`,
      'src/pages/reversed.vue': `<script setup lang="ts">
import BetaBasic from '../components/beta/basic.vue'
import AlphaBasic from '../components/alpha/basic.vue'
</script>
<template><main><BetaBasic /><AlphaBasic /></main></template>`,
    })
    const outDir = createTempDir('vst-css-order-')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, cssMinify: false, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(outDir)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))

    const commonCssFile = files.find((f) => /^assets\/css\/common-[a-f0-9]{8}\.css$/.test(f))
    expect(commonCssFile).toBeDefined()
    expect(files).not.toContain('assets/css/pages/index.css')
    expect(files).not.toContain('assets/css/pages/reversed.css')

    const indexHtml = read(outDir, 'index.html')
    const reversedHtml = read(outDir, 'reversed.html')

    const alphaScopeIndex = indexHtml.match(/<div class="a" (data-v-alpha-basic)>/)?.[1]
    const betaScopeIndex = indexHtml.match(/<div class="b" (data-v-beta-basic)>/)?.[1]
    const alphaScopeReversed = reversedHtml.match(/<div class="a" (data-v-alpha-basic)>/)?.[1]
    const betaScopeReversed = reversedHtml.match(/<div class="b" (data-v-beta-basic)>/)?.[1]

    expect(alphaScopeIndex).toBeTruthy()
    expect(betaScopeIndex).toBeTruthy()
    expect(alphaScopeIndex).not.toBe(betaScopeIndex)
    expect(alphaScopeReversed).toBe(alphaScopeIndex)
    expect(betaScopeReversed).toBe(betaScopeIndex)
    const commonCss = read(outDir, commonCssFile!)
    expect(commonCss).toContain(`[${alphaScopeIndex}]`)
    expect(commonCss).toContain(`[${betaScopeReversed}]`)
    expect(indexHtml).toContain(commonCssFile!)
    expect(reversedHtml).toContain(commonCssFile!)
  })

  it('serves distinct non-colliding virtual CSS in vite dev mode regardless of page visit order', async () => {
    const runDevVisitOrder = async (
      firstRoute: '/card' | '/select',
      secondRoute: '/card' | '/select',
    ) => {
      const root = createCrossDirDemoProject()
      const server = await createServer({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
        optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
        server: { middlewareMode: true },
      })
      const httpServer = http.createServer(server.middlewares)
      await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
      try {
        const addr = httpServer.address()
        const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`

        const htmlByRoute: Record<string, string> = {}
        const cssHrefByRoute: Record<string, string> = {}
        for (const route of [firstRoute, secondRoute]) {
          const html = await (await fetch(`${baseUrl}${route}`)).text()
          htmlByRoute[route] = html
          const href = extractCssHrefs(html).find(
            (h) => h.includes('/components/') && h.includes('basic'),
          )
          expect(href, `Missing basic component CSS link on ${route}`).toBeTruthy()
          cssHrefByRoute[route] = href!
        }

        expect(cssHrefByRoute['/card']).not.toBe(cssHrefByRoute['/select'])

        // Fetch both CSS files AFTER both routes are cached — neither may overwrite the other
        const cardCss = await (await fetch(`${baseUrl}${cssHrefByRoute['/card']}`)).text()
        const selectCss = await (await fetch(`${baseUrl}${cssHrefByRoute['/select']}`)).text()

        expect(cardCss).toContain('rgb(220, 38, 38)')
        expect(cardCss).not.toContain('rgb(37, 99, 235)')
        expect(selectCss).toContain('rgb(37, 99, 235)')
        expect(selectCss).not.toContain('rgb(220, 38, 38)')

        const cardScope = cardCss.match(/\[(data-v-[a-z0-9-]*basic)\]/)?.[1]
        const selectScope = selectCss.match(/\[(data-v-[a-z0-9-]*basic)\]/)?.[1]
        expect(cardScope).toBeTruthy()
        expect(selectScope).toBeTruthy()
        expect(cardScope).not.toBe(selectScope)
        expect(htmlByRoute['/card']).toContain(cardScope!)
        expect(htmlByRoute['/select']).toContain(selectScope!)
      } finally {
        await new Promise<void>((resolve) => httpServer.close(() => resolve()))
        await server.close()
      }
    }

    await runDevVisitOrder('/card', '/select')
    await runDevVisitOrder('/select', '/card')
  })

  it('defensively disambiguates component styles with the same logical filename but different CSS code', () => {
    const makePage = (name: string, css: string): CachedPageCompilation => ({
      route: {
        entryFile: `/proj/src/pages/${name}.vue`,
        htmlFileName: `${name}.html`,
        pagePrefix: name,
        routePath: `/${name}`,
        layouts: [],
      },
      result: {
        html: `<div>${name}</div>`,
        styles: [{ fileName: 'assets/css/components/shared.css', code: css }],
        scripts: [],
        npmImports: [],
        usedFiles: [],
      },
    })

    const p1 = makePage('a', '.x { color: red; }')
    const p2 = makePage('b', '.x { color: blue; }')
    const p3 = makePage('c', '.x { color: blue; }')

    const pageSegments = buildPageCssSegments({
      compiledList: [p1, p2, p3],
      rootDir: '/proj',
      rawUnoCss: null,
      unoFileName: 'assets/css/uno.css',
      rawTransitionsCss: null,
      transitionsFileName: 'assets/css/transitions.css',
    })
    const plan = planSiteCssBuckets({
      compiledList: [p1, p2, p3],
      pageSegments,
      cssCodeSplit: true,
    })
    expect(plan.buckets).toHaveLength(2)
    expect(plan.buckets.map((b) => b.logicalFileName)).toContain('assets/css/pages/a.css')
    expect(plan.buckets.map((b) => b.logicalFileName)).toContain('assets/css/pages/shared.css')
    expect(plan.pageBucketIndices.get('b.html')).toEqual(plan.pageBucketIndices.get('c.html'))

    // Dev variant helper disambiguates incrementally as well
    const devA = makePage('a', '.y { color: green; }')
    const devB = makePage('b', '.y { color: purple; }')
    resolveDevComponentStyleVariants(devB, [devA])
    expect(devB.result.styles[0]!.fileName).toBe('assets/css/components/shared-2.css')
    expect(devB.result.styles[0]!.fileName).not.toBe(devA.result.styles[0]!.fileName)
  })

  it('preserves authored numeric suffixes on Step-2.vue and theme-1.css without stripping -N.css', () => {
    const pageA: CachedPageCompilation = {
      route: {
        entryFile: '/proj/src/pages/a.vue',
        htmlFileName: 'a.html',
        pagePrefix: 'a',
        routePath: '/a',
        layouts: [],
      },
      result: {
        html: '<div>a</div>',
        styles: [
          {
            fileName: 'assets/css/shared/theme.css',
            code: ':root { --t: 0; }',
            sourceFile: '/proj/src/styles/theme.css',
          },
          {
            fileName: 'assets/css/components/step.css',
            code: '.step { color: red; }',
            sourceFile: '/proj/src/components/Step.vue',
          },
        ],
        scripts: [],
        npmImports: [],
        usedFiles: [],
      },
    }
    const pageB: CachedPageCompilation = {
      route: {
        entryFile: '/proj/src/pages/b.vue',
        htmlFileName: 'b.html',
        pagePrefix: 'b',
        routePath: '/b',
        layouts: [],
      },
      result: {
        html: '<div>b</div>',
        styles: [
          {
            fileName: 'assets/css/shared/theme-1.css',
            code: ':root { --t: 1; }',
            sourceFile: '/proj/src/styles/theme-1.css',
          },
          {
            fileName: 'assets/css/components/step-2.css',
            code: '.step-2 { color: blue; }',
            sourceFile: '/proj/src/components/Step-2.vue',
          },
        ],
        scripts: [],
        npmImports: [],
        usedFiles: [],
      },
    }

    resolveDevComponentStyleVariants(pageB, [pageA])
    expect(pageB.result.styles[0]!.fileName).toBe('assets/css/shared/theme-1.css')
    expect(pageB.result.styles[1]!.fileName).toBe('assets/css/components/step-2.css')
  })
})
