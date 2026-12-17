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

afterEach(cleanup)

describe('vite-plugin-vue-static target, PostCSS, UnoCSS, and injection safety', () => {
  it('downlevels ESNext JS syntax to target (e.g. es2018) and runs configured PostCSS plugins on emitted CSS', async () => {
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
        }
      },
    }

    const es2018Out = createTempDir('vst-es2018-')
    const es2023Out = createTempDir('vst-es2023-')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      css: {
        postcss: {
          plugins: [webkitBackdropPlugin],
        },
      },
      build: { outDir: es2018Out, emptyOutDir: true },
      plugins: [vueStatic({ target: 'es2018' })],
    })

    const es2018Js = fs.readFileSync(path.join(es2018Out, 'assets/js/pages/index.js'), 'utf-8')
    expect(es2018Js).not.toContain('??=')
    expect(es2018Js).not.toContain('?.')

    const es2018Css = fs.readFileSync(path.join(es2018Out, 'assets/css/pages/index.css'), 'utf-8')
    expect(es2018Css).toContain('-webkit-backdrop-filter: blur(8px)')
    expect(es2018Css).toContain('backdrop-filter: blur(8px)')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: es2023Out, emptyOutDir: true },
      plugins: [vueStatic({ target: 'es2023' })],
    })

    const es2023Js = fs.readFileSync(path.join(es2023Out, 'assets/js/pages/index.js'), 'utf-8')
    expect(es2023Js).toContain('??=')
    expect(es2023Js).toContain('?.')
  })

  it('defaults Vite build and transform target to es2023 and allows overriding target', () => {
    const defaultPlugin = vueStatic()
    const configHook = defaultPlugin.config
    expect(typeof configHook).toBe('function')

    if (typeof configHook === 'function') {
      const defaultResult = configHook.call(
        {} as never,
        {},
        { command: 'build', mode: 'production' },
      )
      expect(defaultResult).toMatchObject({
        esbuild: { target: 'es2023' },
        build: { target: 'es2023', minify: false },
      })

      const customPlugin = vueStatic({ target: 'es2020' })
      const customHook = customPlugin.config
      if (typeof customHook === 'function') {
        const customResult = customHook.call(
          {} as never,
          {},
          { command: 'build', mode: 'production' },
        )
        expect(customResult).toMatchObject({
          esbuild: { target: 'es2020' },
          build: { target: 'es2020', minify: false },
        })
      }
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
    ).toThrow(/不合法/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'a\\b' }, 'docs/[slug].vue'),
    ).toThrow(/不合法/)
    expect(() =>
      substituteRouteParams(['docs', '[slug]'], { slug: 'bad\0id' }, 'docs/[slug].vue'),
    ).toThrow(/不合法/)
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

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const unoCss = fs.readFileSync(path.join(root, 'dist/assets/css/uno.css'), 'utf-8')
    expect(unoCss).toContain('.bg-slate-900')
    expect(unoCss).toContain('.text-slate-100')
    expect(unoCss).not.toContain('.bg-fuchsia-950')
    expect(unoCss).not.toContain('.text-lime-300')
  })

  it('supports unoStrategy split (default) with 4-layer CSS order and shared mode', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Uno Strategy</title></head><body></body></html>
`,
      'src/pages/layout.vue': `<template>
  <div class="shell flex"><slot /></div>
</template>
<style scoped>
.shell { min-height: 100vh; }
</style>
`,
      'src/pages/page-a.vue': `<template>
  <section class="hero flex bg-purple-700">Page A</section>
</template>
<style scoped>
.hero {
  backdrop-filter: blur(6px);
  background: crimson;
}
</style>
`,
      'src/pages/page-b.vue': `<template>
  <section class="flex">Page B</section>
</template>
`,
    })

    const webkitBackdropPlugin = {
      postcssPlugin: 'test-split-webkit-backdrop',
      Declaration(decl: { prop: string; value: string; cloneBefore: (o: object) => void }) {
        if (decl.prop === 'backdrop-filter') {
          decl.cloneBefore({ prop: '-webkit-backdrop-filter', value: decl.value })
        }
      },
    }

    const splitOut = createTempDir('vst-uno-split-')
    const sharedOut = createTempDir('vst-uno-shared-')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      css: { postcss: { plugins: [webkitBackdropPlugin] } },
      build: { outDir: splitOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()], safelist: ['bg-amber-500'] }), vueStatic()],
    })

    const splitFiles = listFilesRecursive(splitOut)
    expect(splitFiles).toContain('assets/css/uno.css')
    expect(splitFiles).toContain('assets/css/transitions.css')
    expect(splitFiles).toContain('assets/css/components/layout.css')
    expect(splitFiles).toContain('assets/css/pages/page-a.css')
    expect(splitFiles).not.toContain('assets/css/pages/page-b.css')

    const splitUno = fs.readFileSync(path.join(splitOut, 'assets/css/uno.css'), 'utf-8')
    expect(splitUno).toContain('.flex')
    expect(splitUno).toContain('.bg-amber-500')
    expect(splitUno).not.toContain('.bg-purple-700')

    const pageACss = fs.readFileSync(path.join(splitOut, 'assets/css/pages/page-a.css'), 'utf-8')
    expect(pageACss).toContain('.bg-purple-700')
    expect(pageACss).not.toContain('.bg-amber-500')
    expect(pageACss).toContain('-webkit-backdrop-filter: blur(6px)')
    expect(pageACss).toContain('background: crimson')
    expect(pageACss.indexOf('.bg-purple-700')).toBeLessThan(pageACss.indexOf('background: crimson'))

    const pageAHtml = fs.readFileSync(path.join(splitOut, 'page-a.html'), 'utf-8')
    const unoIdx = pageAHtml.indexOf('./assets/css/uno.css')
    const transIdx = pageAHtml.indexOf('./assets/css/transitions.css')
    const compIdx = pageAHtml.indexOf('./assets/css/components/layout.css')
    const pageIdx = pageAHtml.indexOf('./assets/css/pages/page-a.css')
    expect(unoIdx).toBeGreaterThan(-1)
    expect(transIdx).toBeGreaterThan(unoIdx)
    expect(compIdx).toBeGreaterThan(transIdx)
    expect(pageIdx).toBeGreaterThan(compIdx)

    const pageBHtml = fs.readFileSync(path.join(splitOut, 'page-b.html'), 'utf-8')
    expect(pageBHtml).toContain('./assets/css/uno.css')
    expect(pageBHtml).not.toContain('pages/page-b.css')
    expect(pageBHtml).not.toContain('pages/page-a.css')

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: sharedOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ unoStrategy: 'shared' })],
    })

    const sharedUno = fs.readFileSync(path.join(sharedOut, 'assets/css/uno.css'), 'utf-8')
    expect(sharedUno).toContain('.flex')
    expect(sharedUno).toContain('.bg-purple-700')

    const sharedPageACss = fs.readFileSync(
      path.join(sharedOut, 'assets/css/pages/page-a.css'),
      'utf-8',
    )
    expect(sharedPageACss).not.toContain('.bg-purple-700')
    expect(sharedPageACss).toContain('background: crimson')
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

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: relativeOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    expect(fs.readFileSync(path.join(relativeOut, 'index.html'), 'utf-8')).toContain(
      'href="./favicon.svg"',
    )
    expect(fs.readFileSync(path.join(relativeOut, 'docs/guide.html'), 'utf-8')).toContain(
      'href="../favicon.svg"',
    )
    expect(fs.readFileSync(path.join(relativeOut, 'docs/guide.html'), 'utf-8')).toContain(
      'href="https://example.com"',
    )

    await build({
      root,
      base: '/Vue-static-template/',
      configFile: false,
      logLevel: 'silent',
      build: { outDir: baseOut, emptyOutDir: true },
      plugins: [vueStatic()],
    })

    expect(fs.readFileSync(path.join(baseOut, 'index.html'), 'utf-8')).toContain(
      'href="/Vue-static-template/favicon.svg"',
    )
    expect(fs.readFileSync(path.join(baseOut, 'docs/guide.html'), 'utf-8')).toContain(
      'href="/Vue-static-template/favicon.svg"',
    )
  })
})
