import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { injectIntoHtmlShell } from '../src/html.js'
import { substituteRouteParams } from '../src/assets/paths-loader.js'
import { createVendorEntrySource } from '../src/assets/vendor.js'
import { vueStatic } from '../src/index.js'
import { createTempTracker, listFilesRecursive } from './helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('vite-plugin-vue-static target, PostCSS, UnoCSS, and injection safety', () => {
  it('delegates JS target & transform plugins to Vite 8 natively and runs configured PostCSS plugins on CSS', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Target & PostCSS</title></head><body></body></html>
`,
      'src/pages/index.vue': `<script setup lang="ts">
const info = ref<{ label?: string }>({ label: 'ready' })
let cache: string | null = null

function handleClick() {
  cache ??= info.value?.label ?? 'fallback'
  info.value = { label: cache }
}
</script>

<template>
  <button class="glass-btn" @click="handleClick">{{ info.label }}</button>
</template>

<style scoped>
.glass-btn {
  backdrop-filter: blur(8px);
}
</style>
`,
    })

    const webkitBackdropPlugin = {
      postcssPlugin: 'test-webkit-backdrop',
      Declaration(decl: { prop: string; value: string; cloneBefore: (o: object) => void }) {
        if (decl.prop === 'backdrop-filter') {
          decl.cloneBefore({ prop: '-webkit-backdrop-filter', value: decl.value })
          decl.cloneBefore({ prop: '--postcss-ran', value: '1' })
        }
      },
    }

    const customBannerTransform = {
      name: 'test-user-js-transform',
      transform(code: string, id: string) {
        if (id.includes('assets/js/pages/index.js')) {
          return code.replace(/['"]fallback['"]/g, "'transformed-by-vite-plugin'")
        }
        return null
      },
    }

    const es2018Out = createTempDir('vst-es2018-')
    const defaultOut = createTempDir('vst-default-target-')

    await runBuild({
      root,
      css: { postcss: { plugins: [webkitBackdropPlugin] } },
      build: { target: 'es2018', outDir: es2018Out, emptyOutDir: true },
      plugins: [vueStatic(), customBannerTransform],
    })

    const es2018Js = read(es2018Out, 'assets/js/pages/index.js')
    expect(es2018Js).not.toContain('??=')
    expect(es2018Js).not.toContain('?.')
    expect(es2018Js).toContain('transformed-by-vite-plugin')

    const es2018Css = read(es2018Out, 'assets/css/pages/index.css')
    expect(es2018Css).toContain('-webkit-backdrop-filter:blur(8px)')
    expect(es2018Css).toContain('backdrop-filter:blur(8px)')
    expect(es2018Css).toContain('--postcss-ran:1')

    // Without build.target override, Vite 8 defaults to baseline-widely-available (keeps ??= and ?.)
    await runBuild({
      root,
      build: { outDir: defaultOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const defaultJs = read(defaultOut, 'assets/js/pages/index.js')
    expect(defaultJs).toContain('??=')
    expect(defaultJs).toContain('?.')
  })

  it('leaves build.target untouched for Vite 8 defaults and sets minify: false for readable business JS', () => {
    const defaultPlugin = vueStatic()
    const configHook = defaultPlugin.config
    expect(typeof configHook).toBe('function')

    if (typeof configHook === 'function') {
      const defaultResult = configHook.call(
        {} as never,
        {},
        { command: 'build', mode: 'production' },
      ) as { build?: Record<string, unknown> }
      expect(defaultResult.build?.minify).toBe(false)
      expect(defaultResult.build?.cssMinify).toBe(true)
      expect(defaultResult.build?.target).toBeUndefined()

      const noCssMinifyResult = configHook.call(
        {} as never,
        { build: { cssMinify: false } },
        { command: 'build', mode: 'production' },
      ) as { build?: Record<string, unknown> }
      expect(noCssMinifyResult.build?.cssMinify).toBe(false)
    }
  })

  it("handles $& / $$ / $` / $' safely in HTML injection, emits both default and namespace vendor exports, and rejects unsafe route params", () => {
    const shell = `<!doctype html><html lang="en"><head><title>Old</title></head><body></body></html>`
    const bodyWithDollars = `<pre>const re = s.replace(/x/g, '$& $$ $\` $\\'')</pre>`
    const injected = injectIntoHtmlShell(shell, {
      bodyHtml: bodyWithDollars,
      styleHrefs: ['./assets/css/uno.css'],
      scriptSrcs: [],
      meta: {
        title: 'Price $$ & $& Title',
        description: "Desc $' and $`",
      },
    })
    expect(injected).toContain(bodyWithDollars)
    expect(injected).toContain('<title>Price $$ &amp; $&amp; Title</title>')
    expect(injected).toContain(`content="Desc $' and $\`"`)

    const vendorEntry = createVendorEntrySource({
      pkgName: 'dayjs',
      fileName: 'dayjs.js',
      named: new Set(),
      hasDefault: true,
      hasNamespace: true,
    })
    expect(vendorEntry).toContain(`export { default } from "dayjs"`)
    expect(vendorEntry).toContain(`export * from "dayjs"`)

    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: '.' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a\\b' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'bad\0id' }, 'docs/[slug].vue'),
    ).toThrow(/Invalid param/)
  })

  it('strips <pre> inner code bodies during UnoCSS HTML extraction while keeping <pre class="...">', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>UnoCSS Pre Strip</title></head><body></body></html>
`,
      'src/pages/snippets/[slug].paths.json': JSON.stringify([
        {
          params: { slug: 'demo' },
          props: {
            codeHtml:
              '<pre class="bg-slate-900 text-slate-100"><code>&lt;div class="bg-fuchsia-950 text-lime-300"&gt;code example&lt;/div&gt;</code></pre>',
          },
          meta: { title: 'Code Snippet' },
        },
      ]),
      'src/pages/snippets/[slug].vue': `<script setup lang="ts">
const { codeHtml } = defineProps<{ codeHtml: string }>()
</script>
<template>
  <main class="p-6"><div v-html="codeHtml"></div></main>
</template>
`,
    })

    await runBuild({ root, plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()] })

    const unoFile = listFilesRecursive(path.join(root, 'dist')).find((f) =>
      /^assets\/css\/uno-[a-f0-9]+\.css$/.test(f),
    )
    expect(unoFile).toBeDefined()
    const unoCss = read(path.join(root, 'dist'), unoFile!)
    expect(unoCss).toContain('.bg-slate-900')
    expect(unoCss).toContain('.text-slate-100')
    expect(unoCss).not.toContain('.bg-fuchsia-950')
    expect(unoCss).not.toContain('.text-lime-300')
  })

  it('supports layered hash strategies (external/all/none) and preserves Vite-processed global CSS across nested pages', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="stylesheet" href="./src/global.css" />
    <title>CSS & Hash</title>
  </head>
  <body></body>
</html>
`,
      'src/global.css': `:root { --brand: #10b981; }\nbody { color: var(--brand); }\n`,
      'src/pages/layout.vue': `<template>
  <div class="shell flex"><slot /></div>
</template>
<style scoped>
.shell { min-height: 100vh; }
</style>
`,
      'src/pages/index.vue': `<script setup lang="ts">
const count = ref(0)
function inc() { count.value++ }
</script>
<template>
  <button class="hero flex bg-purple-700" @click="inc">{{ count }}</button>
</template>
<style scoped>
.hero { background: crimson; }
</style>
`,
      'src/pages/docs/guide.vue': `<template>
  <section class="flex">Guide</section>
</template>
`,
    })

    const externalOut = createTempDir('vst-hash-ext-')
    const allOut = createTempDir('vst-hash-all-')
    const noneOut = createTempDir('vst-hash-none-')

    // 1. Default hash: 'external'
    await runBuild({
      root,
      build: { outDir: externalOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()], safelist: ['bg-amber-500'] }), vueStatic()],
    })
    const extFiles = listFilesRecursive(externalOut)
    const extUno = extFiles.find((f) => /^assets\/css\/uno-[a-f0-9]+\.css$/.test(f))
    const extTrans = extFiles.find((f) => /^assets\/css\/transitions-[a-f0-9]+\.css$/.test(f))
    const extGlobal = extFiles.find((f) => /^assets\/css\/index-[\w-]+\.css$/.test(f))
    expect(extUno).toBeDefined()
    expect(extTrans).toBeDefined()
    expect(extGlobal).toBeDefined()
    expect(extFiles).toContain('assets/css/components/layout.css')
    expect(extFiles).toContain('assets/css/pages/index.css')
    expect(extFiles).toContain('assets/js/pages/index.js')

    const extUnoCss = read(externalOut, extUno!)
    expect(extUnoCss).toContain('.flex')
    expect(extUnoCss).toContain('.bg-amber-500')
    expect(extUnoCss).toContain('.bg-purple-700')

    const homeHtml = read(externalOut, 'index.html')
    expect(homeHtml).not.toContain('./src/global.css')
    const globalIdx = homeHtml.indexOf(`./${extGlobal}`)
    const unoIdx = homeHtml.indexOf(`./${extUno}`)
    const transIdx = homeHtml.indexOf(`./${extTrans}`)
    const compIdx = homeHtml.indexOf('./assets/css/components/layout.css')
    const pageIdx = homeHtml.indexOf('./assets/css/pages/index.css')
    expect(globalIdx).toBeGreaterThan(-1)
    expect(unoIdx).toBeGreaterThan(globalIdx)
    expect(transIdx).toBeGreaterThan(unoIdx)
    expect(compIdx).toBeGreaterThan(transIdx)
    expect(pageIdx).toBeGreaterThan(compIdx)

    const nestedHtml = read(externalOut, 'docs/guide.html')
    expect(nestedHtml).toContain(`../${extGlobal}`)
    expect(nestedHtml).toContain(`../${extUno}`)
    expect(nestedHtml).not.toContain('./src/global.css')

    // 2. hash: 'all' — user JS and CSS also hashed while remaining readable
    await runBuild({
      root,
      build: { outDir: allOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ hash: 'all' })],
    })
    const allFiles = listFilesRecursive(allOut)
    const hashedPageJs = allFiles.find((f) => /^assets\/js\/pages\/index-[\w-]+\.js$/.test(f))
    const hashedCompCss = allFiles.find((f) =>
      /^assets\/css\/components\/layout-[a-f0-9]+\.css$/.test(f),
    )
    expect(hashedPageJs).toBeDefined()
    expect(hashedCompCss).toBeDefined()
    expect(read(allOut, hashedPageJs!)).toContain('function inc()')

    // 3. hash: 'none' — no hashes on generated CSS/JS
    await runBuild({
      root,
      build: { outDir: noneOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ hash: 'none' })],
    })
    const noneFiles = listFilesRecursive(noneOut)
    expect(noneFiles).toContain('assets/css/uno.css')
    expect(noneFiles).toContain('assets/css/transitions.css')
    expect(noneFiles).toContain('assets/js/pages/index.js')
  })

  it('rebases shell <link rel="icon"> hrefs for nested routes and explicit base paths', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
    <link rel="preconnect" href="https://example.com" />
    <title>Favicon Test</title>
  </head>
  <body></body>
</html>
`,
      'public/favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"></svg>\n',
      'src/pages/index.vue': '<template><main>Home</main></template>\n',
      'src/pages/docs/guide.vue': '<template><main>Guide</main></template>\n',
    })

    const relativeOut = createTempDir('vst-favicon-rel-')
    const baseOut = createTempDir('vst-favicon-base-')

    await runBuild({
      root,
      build: { outDir: relativeOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    expect(read(relativeOut, 'index.html')).toContain('href="./favicon.svg"')
    expect(read(relativeOut, 'docs/guide.html')).toContain('href="../favicon.svg"')
    expect(read(relativeOut, 'docs/guide.html')).toContain('href="https://example.com"')

    await runBuild({
      root,
      base: '/Vue-static-template/',
      build: { outDir: baseOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    expect(read(baseOut, 'index.html')).toContain('href="/Vue-static-template/favicon.svg"')
    expect(read(baseOut, 'docs/guide.html')).toContain('href="/Vue-static-template/favicon.svg"')
  })

  it('minifies all emitted CSS by default via Lightning CSS and emits formatted CSS when build.cssMinify is false', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="zh-CN"><head><link rel="stylesheet" href="./src/global.css" /><title>CSS Minify</title></head><body></body></html>`,
      'src/global.css': `:root {\n  --brand: #10b981;\n}\nbody {\n  color: var(--brand);\n}\n`,
      'src/pages/layout.vue': `<template><div class="shell flex"><slot /></div></template><style scoped>.shell { min-height: 100vh; }</style>`,
      'src/pages/index.vue': `<template><main class="hero p-4">Home</main></template><style scoped>.hero { color: #ffffff; }</style>`,
      'src/pages/about.vue': `<template><main class="p-4">About</main></template>`,
    })
    const minOut = createTempDir('vst-css-min-')
    const rawOut = createTempDir('vst-css-raw-')
    const buildWith = (outDir: string, cssMinify?: boolean) =>
      runBuild({
        root,
        build: { outDir, emptyOutDir: true, ...(cssMinify !== undefined ? { cssMinify } : {}) },
        plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
      })

    await buildWith(minOut)
    await buildWith(rawOut, false)

    const findCss = (dir: string, re: RegExp) => listFilesRecursive(dir).find((f) => re.test(f))!
    const pairs: Array<[string, string]> = [
      [
        findCss(minOut, /^assets\/css\/index-[\w-]+\.css$/),
        findCss(rawOut, /^assets\/css\/index-[\w-]+\.css$/),
      ],
      [
        findCss(minOut, /^assets\/css\/uno-[a-f0-9]+\.css$/),
        findCss(rawOut, /^assets\/css\/uno-[a-f0-9]+\.css$/),
      ],
      [
        findCss(minOut, /^assets\/css\/transitions-[a-f0-9]+\.css$/),
        findCss(rawOut, /^assets\/css\/transitions-[a-f0-9]+\.css$/),
      ],
      ['assets/css/components/layout.css', 'assets/css/components/layout.css'],
      ['assets/css/pages/index.css', 'assets/css/pages/index.css'],
    ]
    for (const [minFile, rawFile] of pairs) {
      const minCss = read(minOut, minFile)
      const rawCss = read(rawOut, rawFile)
      expect(minCss.trim(), minFile).not.toContain('\n')
      expect(rawCss, rawFile).toContain('\n  ')
      if (!minFile.includes('transitions')) {
        expect(minCss.length, minFile).toBeLessThan(rawCss.length)
      }
    }
    expect(read(minOut, 'assets/css/pages/index.css')).toContain('color:#fff')
    expect(read(rawOut, 'assets/css/pages/index.css')).toContain('color: #ffffff;')
    expect(read(minOut, pairs[2]![0])).toContain('animation-duration:.12s')
    expect(read(rawOut, pairs[2]![1])).toContain('animation-duration: 120ms;')
  })
})
