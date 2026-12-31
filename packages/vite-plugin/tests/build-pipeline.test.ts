import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { injectIntoHtmlShell } from '../src/html.js'
import { substituteRouteParams } from '../src/assets/paths-loader.js'
import { loadDevVendorModule } from '../src/assets/vendor.js'
import { vueStatic } from '../src/index.js'
import { createTempTracker, listFilesRecursive } from './helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const findFile = (dir: string, re: RegExp) => listFilesRecursive(dir).find((f) => re.test(f))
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

    const es2018Js = read(es2018Out, findFile(es2018Out, /^assets\/js\/pages\/index-[\w-]+\.js$/)!)
    expect(es2018Js).not.toContain('??=')
    expect(es2018Js).not.toContain('?.')
    expect(es2018Js).toContain('transformed-by-vite-plugin')

    const es2018Css = read(
      es2018Out,
      findFile(es2018Out, /^assets\/css\/pages\/index-[\w-]+\.css$/)!,
    )
    expect(es2018Css).toContain('-webkit-backdrop-filter:blur(8px)')
    expect(es2018Css).toContain('backdrop-filter:blur(8px)')
    expect(es2018Css).toContain('--postcss-ran:1')

    // Without build.target override, Vite 8 defaults to baseline-widely-available (keeps ??= and ?.)
    await runBuild({
      root,
      build: { outDir: defaultOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const defaultJs = read(
      defaultOut,
      findFile(defaultOut, /^assets\/js\/pages\/index-[\w-]+\.js$/)!,
    )
    expect(defaultJs).toContain('??=')
    expect(defaultJs).toContain('?.')
  })

  it('leaves build.target and build.minify untouched for Vite 8 defaults and enables cssMinify by default', () => {
    const defaultPlugin = vueStatic()
    const configHook = defaultPlugin.config
    expect(typeof configHook).toBe('function')

    if (typeof configHook === 'function') {
      const defaultResult = configHook.call(
        {} as never,
        {},
        { command: 'build', mode: 'production' },
      ) as { build?: Record<string, unknown> }
      expect(defaultResult.build?.minify).toBeUndefined()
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

    const pageEntry = { fileName: 'p.js', code: `import d from '../vendor/dayjs.js'\nd()` }
    const route = {
      entryFile: 'i.vue',
      htmlFileName: 'i.html',
      pagePrefix: 'i',
      routePath: '/',
      layouts: [],
    }
    const result = {
      html: '',
      styles: [],
      scripts: [pageEntry],
      npmImports: ['dayjs'],
      usedFiles: [],
    }
    const vendorEntry = loadDevVendorModule('dayjs.js', [{ route, result }])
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
      'index.html': `<!doctype html><html lang="zh-CN"><head><title>UnoCSS Pre Strip</title></head><body></body></html>`,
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
      'src/pages/snippets/[slug].vue': `<script setup lang="ts">\nconst { codeHtml } = defineProps<{ codeHtml: string }>()\n</script>\n<template><main class="p-6"><div v-html="codeHtml"></div></main></template>`,
    })

    await runBuild({ root, plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()] })

    const pageCssFile = findFile(
      path.join(root, 'dist'),
      /^assets\/css\/pages\/snippets\/demo-[a-f0-9]+\.css$/,
    )
    expect(pageCssFile).toBeDefined()
    const unoCss = read(path.join(root, 'dist'), pageCssFile!)
    expect(unoCss).toContain('.bg-slate-900')
    expect(unoCss).toContain('.text-slate-100')
    expect(unoCss).not.toContain('.bg-fuchsia-950')
    expect(unoCss).not.toContain('.text-lime-300')
  })

  it('supports layered hash strategies (external/all/none) and preserves Vite-processed global CSS across nested pages', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /><link rel="stylesheet" href="./src/global.css" /><title>CSS & Hash</title></head><body></body></html>`,
      'src/global.css': `:root { --brand: #10b981; }\nbody { color: var(--brand); }\n`,
      'src/pages/layout.vue': `<template><div class="shell flex"><slot /></div></template><style scoped>.shell { min-height: 100vh; }</style>`,
      'src/pages/index.vue': `<script setup lang="ts">\nconst count = ref(0)\nfunction inc() { count.value++ }\n</script>\n<template><button class="hero flex bg-purple-700" @click="inc">{{ count }}</button></template>\n<style scoped>.hero { background: crimson; }</style>`,
      'src/pages/docs/guide.vue': `<template><section class="flex">Guide</section></template>`,
    })

    const externalOut = createTempDir('vst-hash-ext-')
    const allOut = createTempDir('vst-hash-all-')
    const noneOut = createTempDir('vst-hash-none-')

    // 1. Default hash: 'all' — all CSS and JS hashed and minified by default
    await runBuild({
      root,
      build: { outDir: allOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()], safelist: ['bg-amber-500'] }), vueStatic()],
    })
    const hashedPageJs = findFile(allOut, /^assets\/js\/pages\/index-[\w-]+\.js$/)
    expect(hashedPageJs).toBeDefined()
    expect(findFile(allOut, /^assets\/css\/common-[a-f0-9]+\.css$/)).toBeDefined()
    expect(findFile(allOut, /^assets\/css\/pages\/index-[a-f0-9]+\.css$/)).toBeDefined()
    expect(read(allOut, hashedPageJs!).trim()).not.toContain('\n')

    // 2. hash: 'external' + build.minify: false — shared/global CSS hashed, page CSS & JS readable
    await runBuild({
      root,
      build: { outDir: externalOut, emptyOutDir: true, minify: false },
      plugins: [
        UnoCSS({ presets: [presetWind3()], safelist: ['bg-amber-500'] }),
        vueStatic({ hash: 'external', minifyHtml: false }),
      ],
    })
    const extFiles = listFilesRecursive(externalOut)
    const extCommon = extFiles.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))
    const extGlobal = extFiles.find((f) => /^assets\/css\/index-[\w-]+\.css$/.test(f))
    expect(extCommon).toBeDefined()
    expect(extGlobal).toBeDefined()
    expect(extFiles).toContain('assets/css/pages/index.css')
    expect(extFiles).toContain('assets/js/pages/index.js')
    expect(read(externalOut, 'assets/js/pages/index.js')).toContain('function inc()')
    expect(extFiles.some((f) => f.startsWith('assets/css/components/'))).toBe(false)
    expect(extFiles).not.toContain('assets/css/pages/docs/guide.css')

    const extCommonCss = read(externalOut, extCommon!)
    expect(extCommonCss).toContain('.flex')
    expect(extCommonCss).toContain('.bg-amber-500')
    expect(extCommonCss).toContain('.bg-purple-700')
    expect(extCommonCss).toContain('@view-transition')
    expect(extCommonCss).toContain('.shell[data-v-layout]')

    const homeHtml = read(externalOut, 'index.html')
    expect(homeHtml).not.toContain('./src/global.css')
    const globalIdx = homeHtml.indexOf(`./${extGlobal}`)
    const commonIdx = homeHtml.indexOf(`./${extCommon}`)
    const pageIdx = homeHtml.indexOf('./assets/css/pages/index.css')
    expect(globalIdx).toBeGreaterThan(-1)
    expect(commonIdx).toBeGreaterThan(globalIdx)
    expect(pageIdx).toBeGreaterThan(commonIdx)

    const nestedHtml = read(externalOut, 'docs/guide.html')
    expect(nestedHtml).toContain(`../${extGlobal}`)
    expect(nestedHtml).toContain(`../${extCommon}`)
    expect(nestedHtml).not.toContain('./src/global.css')
    expect(nestedHtml).not.toContain('pages/docs/guide.css')

    // 3. hash: 'none' + build.minify: false — no hashes on generated CSS/JS
    await runBuild({
      root,
      build: { outDir: noneOut, emptyOutDir: true, minify: false },
      plugins: [
        UnoCSS({ presets: [presetWind3()] }),
        vueStatic({ hash: 'none', minifyHtml: false }),
      ],
    })
    const noneFiles = listFilesRecursive(noneOut)
    expect(noneFiles).toContain('assets/css/common.css')
    expect(noneFiles).toContain('assets/css/pages/index.css')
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

    const minPageCss = findFile(minOut, /^assets\/css\/pages\/index-[a-f0-9]+\.css$/)!
    const rawPageCss = findFile(rawOut, /^assets\/css\/pages\/index-[a-f0-9]+\.css$/)!
    const pairs: Array<[string, string]> = [
      [
        findFile(minOut, /^assets\/css\/index-[\w-]+\.css$/)!,
        findFile(rawOut, /^assets\/css\/index-[\w-]+\.css$/)!,
      ],
      [
        findFile(minOut, /^assets\/css\/common-[a-f0-9]+\.css$/)!,
        findFile(rawOut, /^assets\/css\/common-[a-f0-9]+\.css$/)!,
      ],
      [minPageCss, rawPageCss],
    ]
    for (const [minFile, rawFile] of pairs) {
      const minCss = read(minOut, minFile)
      const rawCss = read(rawOut, rawFile)
      expect(minCss.trim(), minFile).not.toContain('\n')
      expect(rawCss, rawFile).toContain('\n  ')
      expect(minCss.length, minFile).toBeLessThan(rawCss.length)
    }
    expect(read(minOut, minPageCss)).toContain('color:#fff')
    expect(read(rawOut, rawPageCss)).toContain('color: #ffffff;')
    expect(read(rawOut, pairs[1]![1])).toContain('/* --- uno.css --- */')
    expect(read(rawOut, pairs[1]![1])).toContain('/* --- transitions.css --- */')
    expect(read(minOut, pairs[1]![0])).toContain('animation-duration:.12s')
    expect(read(rawOut, pairs[1]![1])).toContain('animation-duration: 120ms;')
  })
})
