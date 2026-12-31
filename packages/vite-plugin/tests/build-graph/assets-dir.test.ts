import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { createLayoutAssetPaths, normalizeAssetsDir } from '../../src/assets/build/layout-paths.js'
import { resolveLayoutAssetFileName } from '../../src/assets/post-process.js'
import {
  analyzeBuildInlineData,
  analyzeSideEffectVendorImports,
} from '../../src/assets/report/inline-data.js'
import { checkPageStaticLinks } from '../../src/cli/links.js'
import { checkSite, vueStatic } from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, createTempDir, cleanup } = createTempTracker()

// Valid >4 KB PNG payload (avoids assetsInlineLimit so images emit to disk)
const LARGE_PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(5 * 1024, 0xab),
])

afterEach(cleanup)

describe('normalizeAssetsDir & createLayoutAssetPaths', () => {
  it('normalizes slashes, backslashes, and falls back to assets when empty', () => {
    expect(normalizeAssetsDir(undefined)).toBe('assets')
    expect(normalizeAssetsDir('')).toBe('assets')
    expect(normalizeAssetsDir('   ')).toBe('assets')
    expect(normalizeAssetsDir('/')).toBe('assets')
    expect(normalizeAssetsDir('./')).toBe('assets')
    expect(normalizeAssetsDir('.')).toBe('assets')
    expect(normalizeAssetsDir('/assets/')).toBe('assets')
    expect(normalizeAssetsDir('/lulu/assets/')).toBe('lulu/assets')
    expect(normalizeAssetsDir('./framework//assets/')).toBe('framework/assets')
    expect(normalizeAssetsDir('hooks\\assets\\')).toBe('hooks/assets')
  })

  it('maps logical paths, chunk names, and classifies emitted chunks under custom assetsDir', () => {
    const lulu = createLayoutAssetPaths('/lulu/assets/')
    expect(lulu.assetsDir).toBe('lulu/assets')
    expect(lulu.styleCssFile).toBe('lulu/assets/css/style.css')
    expect(lulu.commonCssFile).toBe('lulu/assets/css/common.css')
    expect(lulu.vendorJsDir).toBe('lulu/assets/js/vendor')
    expect(lulu.toOutputPath('assets/js/pages/index.js')).toBe('lulu/assets/js/pages/index.js')
    expect(lulu.toOutputChunkName('assets/js/components/btn')).toBe('lulu/assets/js/components/btn')

    expect(lulu.isBusinessJsChunk('lulu/assets/js/pages/lulu-index.js')).toBe(true)
    expect(lulu.isBusinessJsChunk('lulu/assets/js/chunks/shared-abc123.js')).toBe(true)
    expect(lulu.isBusinessJsChunk('lulu/assets/js/vendor/reactivity-abc123.js')).toBe(false)
    expect(lulu.isBusinessJsChunk('assets/js/pages/index.js')).toBe(false)

    expect(lulu.isReactivityVendorChunk('lulu/assets/js/vendor/reactivity-abc123.js')).toBe(true)
    expect(lulu.isReactivityVendorChunk('assets/js/vendor/reactivity-abc123.js')).toBe(false)
    expect(lulu.isDomVendorChunk('lulu/assets/js/vendor/dom-abc123.js')).toBe(true)

    expect(resolveLayoutAssetFileName({ name: 'hero.png' }, 'external', true, 'lulu/assets')).toBe(
      'lulu/assets/images/[name]-[hash][extname]',
    )
    expect(resolveLayoutAssetFileName({ name: 'inter.woff2' }, 'none', true, 'lulu/assets')).toBe(
      'lulu/assets/fonts/[name][extname]',
    )
    expect(
      resolveLayoutAssetFileName({ name: 'style.css' }, 'external', false, 'lulu/assets'),
    ).toBe('lulu/assets/css/global-[hash][extname]')
  })

  it('supports custom assetsDir in inline-data, side-effect vendor, and static link checks', () => {
    const bigPayload = `'${'x'.repeat(20 * 1024)}'`
    const inline = analyzeBuildInlineData({
      emittedScriptMap: new Map([['lulu/assets/js/pages/index.js', `const data = ${bigPayload};`]]),
      actualScriptByLogical: new Map(),
      compiledList: [],
      assetsDir: 'lulu/assets',
    })
    expect(inline.largeChunks.map((c) => c.fileName)).toEqual(['lulu/assets/js/pages/index.js'])

    const vendorHits = analyzeSideEffectVendorImports(
      new Map([
        ['lulu/assets/js/utils/helper.js', `import '../vendor/heavy-abc.js'; export const a = 1;`],
        ['lulu/assets/js/vendor/heavy-abc.js', 'console.log(1);'],
      ]),
      new Map([['lulu/assets/js/utils/helper.js', ['lulu/assets/js/vendor/heavy-abc.js']]]),
      { assetsDir: 'lulu/assets' },
    )
    expect(vendorHits).toHaveLength(1)
    expect(vendorHits[0]?.vendorFileName).toBe('lulu/assets/js/vendor/heavy-abc.js')

    const missing = checkPageStaticLinks({
      html: '<img src="../../lulu/assets/images/missing.png" />',
      htmlFileName: 'en/lulu/index.html',
      entryFile: 'src/pages/lulu/index.vue',
      explicitBase: null,
      knownOutputs: new Set(['lulu/assets/images/missing.png/index.html']),
      assetsDir: 'lulu/assets',
    })
    expect(missing.map((d) => d.code)).toEqual(['MISSING_STATIC_ASSET'])
  })
})

function createMultiLocaleSubsiteProject() {
  const root = createTempProject({
    'package.json': JSON.stringify({ name: 'lulu-subsite', type: 'module' }),
    'index.html': `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="stylesheet" href="/src/global.css" />
  </head>
  <body><div id="app"></div></body>
</html>`,
    'src/global.css': `body { margin: 0; font-family: sans-serif; }`,
    'src/utils/format.ts': `export function formatBadge(label: string, count: number): string {
  return label + ':' + String(count)
}`,
    'src/composables/useCounterState.ts': `import { ref } from 'vite-plugin-vue-static/reactivity'
import { formatBadge } from '../utils/format.js'
export function useCounterState(initial: number) {
  const state = ref({ count: initial })
  function inc() { state.value.count++ }
  function label() { return formatBadge('Clicks', state.value.count) }
  return { state, inc, label }
}`,
    'node_modules/mini-badge-pkg/package.json': JSON.stringify({
      name: 'mini-badge-pkg',
      type: 'module',
      main: './index.js',
    }),
    'node_modules/mini-badge-pkg/index.js': `export function decorateBadge(text) {
  const decorated = '[' + text + ']'
  return decorated
}
`,
    'src/components/InteractiveDemo.vue': `<script setup lang="ts">
import { decorateBadge } from 'mini-badge-pkg'
import { useCounterState } from '../composables/useCounterState.js'
const { state, inc, label } = useCounterState(1)
function bump() {
  inc()
  state.value.count = decorateBadge(label()).length > 0 ? state.value.count : 0
}
</script>
<template>
  <button class="demo-btn" @click="bump">{{ label() }}</button>
</template>
<style scoped>
.demo-btn { padding: 8px 12px; }
</style>`,
    'src/pages/lulu/layout.vue': `<script setup lang="ts">
import logoUrl from '../../media/logo.png'
</script>
<template>
  <div class="lulu-shell">
    <header class="lulu-header"><img :src="logoUrl" alt="Logo" width="32" height="32" /></header>
    <slot />
  </div>
</template>
<style>
.lulu-shell { background-image: url('../../media/bg.png'); }
</style>`,
    'src/pages/lulu/index.vue': `<script setup lang="ts">
import { ref, usePage } from 'vite-plugin-vue-static'
import InteractiveDemo from '../../components/InteractiveDemo.vue'
const page = usePage()
const pinged = ref(false)
function ping() { pinged.value = !pinged.value }
</script>
<template>
  <main class="lulu-home">
    <h1>{{ page.locale === 'en' ? 'LuLu Home' : 'LuLu 首页' }}</h1>
    <button class="ping-btn" @click="ping">{{ pinged ? 'On' : 'Off' }}</button>
    <InteractiveDemo />
  </main>
</template>
<style scoped>
.lulu-home { background-image: url('../../media/hero.png'); }
</style>`,
    'src/pages/lulu/button.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage()
</script>
<template>
  <article class="lulu-doc">
    <h1>{{ page.locale === 'en' ? 'Button' : '按钮' }}</h1>
  </article>
</template>
<style scoped>
.lulu-doc { color: #111; }
</style>`,
  })

  const mediaDir = path.join(root, 'src/media')
  fs.mkdirSync(mediaDir, { recursive: true })
  fs.writeFileSync(path.join(mediaDir, 'logo.png'), LARGE_PNG_BYTES)
  fs.writeFileSync(
    path.join(mediaDir, 'bg.png'),
    Buffer.concat([LARGE_PNG_BYTES, Buffer.from('b')]),
  )
  fs.writeFileSync(
    path.join(mediaDir, 'hero.png'),
    Buffer.concat([LARGE_PNG_BYTES, Buffer.from('h')]),
  )
  return root
}

describe('vite-plugin-vue-static build.assetsDir integration', () => {
  it('emits all CSS, JS, chunks, vendors, images, and HTML/CSS links under lulu/assets with i18n (zh + en) and zero top-level assets leaks', async () => {
    const root = createMultiLocaleSubsiteProject()
    const outDirRel = createTempDir('vue-static-assetsdir-rel-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: outDirRel, emptyOutDir: true, assetsDir: 'lulu/assets', minify: false },
      plugins: [
        vueStatic({
          hash: 'external',
          i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
        }),
      ],
    })

    const files = listFilesRecursive(outDirRel)
    const read = (rel: string) => fs.readFileSync(path.join(outDirRel, rel), 'utf-8')

    // Zero leaks to top-level assets/
    expect(files.filter((f) => f.startsWith('assets/'))).toEqual([])

    // Both zh and en HTML pages emitted
    expect(files).toContain('lulu/index.html')
    expect(files).toContain('en/lulu/index.html')
    expect(files).toContain('lulu/button.html')
    expect(files).toContain('en/lulu/button.html')

    // Layout A CSS, JS, composable, util, vendor, and image outputs all live under lulu/assets/
    const commonCss = files.find((f) => /^lulu\/assets\/css\/common-[\w-]+\.css$/.test(f))
    const shellCss = files.find((f) => /^lulu\/assets\/css\/index-[\w-]+\.css$/.test(f))
    const pageCssFiles = files.filter((f) => /^lulu\/assets\/css\/pages\/.*\.css$/.test(f))
    const reactivityVendor = files.find((f) =>
      /^lulu\/assets\/js\/vendor\/reactivity-[\w-]+\.js$/.test(f),
    )
    const pkgVendor = files.find((f) =>
      /^lulu\/assets\/js\/vendor\/mini-badge-pkg-[\w-]+\.js$/.test(f),
    )
    const bgImg = files.find((f) => /^lulu\/assets\/images\/bg-[\w-]+\.png$/.test(f))
    const heroImg = files.find((f) => /^lulu\/assets\/images\/hero-[\w-]+\.png$/.test(f))
    const logoImg = files.find((f) => /^lulu\/assets\/images\/logo-[\w-]+\.png$/.test(f))

    expect(commonCss).toBeDefined()
    expect(shellCss).toBeDefined()
    expect(pageCssFiles.length).toBeGreaterThanOrEqual(2)
    expect(reactivityVendor).toBeDefined()
    expect(pkgVendor).toBeDefined()
    expect(bgImg).toBeDefined()
    expect(heroImg).toBeDefined()
    expect(logoImg).toBeDefined()
    expect(files).toContain('lulu/assets/js/pages/lulu/index.js')
    expect(files).toContain('lulu/assets/js/pages/en/lulu/index.js')
    expect(files).toContain('lulu/assets/js/components/interactive-demo.js')
    expect(files).toContain('lulu/assets/js/composables/use-counter-state.js')
    expect(files).toContain('lulu/assets/js/utils/format.js')

    // Every relative HTML link/script/preload/img and JS import resolves cleanly
    assertValidStaticLinks(files, read)

    // Both zh and en HTML share the exact same lulu/assets/ CSS, component, vendor, and image files
    const zhHtml = read('lulu/index.html')
    const enHtml = read('en/lulu/index.html')
    expect(zhHtml).toContain(`href="./${commonCss!.slice('lulu/'.length)}"`)
    expect(enHtml).toContain(`href="../../${commonCss!}"`)
    expect(zhHtml).toContain('src="./assets/js/pages/lulu/index.js"')
    expect(enHtml).toContain('src="../../lulu/assets/js/pages/en/lulu/index.js"')
    expect(enHtml).toContain(
      'rel="modulepreload" href="../../lulu/assets/js/components/interactive-demo.js"',
    )
    expect(enHtml).toContain(`rel="modulepreload" href="../../${reactivityVendor!}"`)
    expect(enHtml).toContain(`rel="modulepreload" href="../../${pkgVendor!}"`)
    expect(enHtml).toContain(`src="../../${logoImg!}"`)

    // CSS url(...) rewrites point cleanly from lulu/assets/css/ and lulu/assets/css/pages/ to lulu/assets/images/
    expect(read(commonCss!)).toContain(`../images/${path.posix.basename(bgImg!)}`)
    const heroCss = pageCssFiles.find((f) => read(f).includes('.lulu-home'))
    expect(heroCss).toBeDefined()
    expect(read(heroCss!)).toContain(`../../images/${path.posix.basename(heroImg!)}`)

    // Vendor chunks under custom assetsDir are still minified when build.minify is false
    expect(read(pkgVendor!)).not.toContain('\n  const decorated =')

    // Explicit base build (/Vue-static-template/) prefixes every asset with /Vue-static-template/lulu/assets/
    const outDirBase = createTempDir('vue-static-assetsdir-base-')
    await build({
      root,
      base: '/Vue-static-template/',
      configFile: false,
      logLevel: 'silent',
      build: { outDir: outDirBase, emptyOutDir: true, assetsDir: '/lulu/assets/', minify: false },
      plugins: [
        vueStatic({
          hash: 'external',
          i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
        }),
      ],
    })
    const baseFiles = listFilesRecursive(outDirBase)
    expect(baseFiles.filter((f) => f.startsWith('assets/'))).toEqual([])
    const baseEnHtml = fs.readFileSync(path.join(outDirBase, 'en/lulu/index.html'), 'utf-8')
    expect(baseEnHtml).toContain('href="/Vue-static-template/lulu/assets/css/common-')
    expect(baseEnHtml).toContain('href="/Vue-static-template/lulu/assets/css/index-')
    expect(baseEnHtml).toContain('src="/Vue-static-template/lulu/assets/js/pages/en/lulu/index.js"')
    expect(baseEnHtml).toContain('rel="modulepreload" href="/Vue-static-template/lulu/assets/js/')
    expect(baseEnHtml).toContain('src="/Vue-static-template/lulu/assets/images/logo-')
  })

  it('supports compact bundleStrategy, cssCodeSplit: false, strictStatic attribution, and checkSite under custom assetsDir', async () => {
    const root = createMultiLocaleSubsiteProject()
    const outDir = createTempDir('vue-static-assetsdir-compact-')
    const diagnostics: Array<{ code: string; message: string }> = []

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: {
        outDir,
        emptyOutDir: true,
        assetsDir: '/framework/assets/',
        cssCodeSplit: false,
      },
      plugins: [
        vueStatic({
          bundleStrategy: 'compact',
          i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
          strictStatic: ['/lulu/'],
          diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'warn' } },
          onDiagnostic(d) {
            diagnostics.push({ code: d.code, message: d.message })
          },
        }),
      ],
    })

    const files = listFilesRecursive(outDir)
    expect(files.filter((f) => f.startsWith('assets/'))).toEqual([])
    expect(files.some((f) => /^framework\/assets\/css\/style-[\w-]+\.css$/.test(f))).toBe(true)
    expect(files.some((f) => /^framework\/assets\/css\/global-[\w-]+\.css$/.test(f))).toBe(true)
    expect(
      files.some((f) => /^framework\/assets\/js\/vendor\/reactivity-[\w-]+\.js$/.test(f)),
    ).toBe(true)
    expect(
      files.some((f) => /^framework\/assets\/js\/pages\/lulu\/index-[\w-]+\.js$/.test(f)),
    ).toBe(true)
    expect(
      files.some((f) => /^framework\/assets\/js\/pages\/en\/lulu\/index-[\w-]+\.js$/.test(f)),
    ).toBe(true)

    // strictStatic & client-js reactivity attribution still detect the violation and reactivity runtime
    const violation = diagnostics.find((d) => d.code === 'STRICT_STATIC_VIOLATION')
    expect(violation).toBeDefined()
    expect(violation?.message).toContain('shared reactivity runtime')
    expect(violation?.message).toContain('framework/assets/js/')

    // checkSite({ full: true }) honors custom build.assetsDir without false MISSING_STATIC_ASSET errors
    fs.writeFileSync(
      path.join(root, 'vite.config.ts'),
      `import { vueStatic } from ${JSON.stringify(path.resolve('packages/vite-plugin/dist/index.js'))}
export default {
  build: { assetsDir: 'framework/assets' },
  plugins: [vueStatic({ i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] } })],
}`,
      'utf-8',
    )
    const checkResult = await checkSite({ root, full: true })
    expect(checkResult.ok).toBe(true)
    expect(checkResult.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  })
})
