import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { vueStatic } from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('production CSS bundling modes, LCP layering, global isolation, and sanitization', () => {
  it('merges a single non-index page into assets/css/pages/<pagePrefix>.css and emits zero CSS files for unstyled sites', async () => {
    const landingRoot = createTempProject({
      'index.html': `<!doctype html><html><head><title>Landing</title></head><body></body></html>`,
      'src/components/Hero.vue': `<template><section class="hero p-4">Hi</section></template>
<style scoped>.hero { color: #0ea5e9; }</style>`,
      'src/pages/landing.vue': `<script setup lang="ts">
import Hero from '../components/Hero.vue'
</script>
<template><main class="landing"><Hero /></main></template>
<style scoped>.landing { margin: 0; }</style>`,
    })
    const landingOut = createTempDir('vst-css-single-')
    await runBuild({
      root: landingRoot,
      build: { outDir: landingOut, emptyOutDir: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })

    const landingFiles = listFilesRecursive(landingOut)
    const cssFiles = landingFiles.filter((f) => f.endsWith('.css'))
    expect(cssFiles).toHaveLength(1)
    expect(cssFiles[0]).toMatch(/^assets\/css\/pages\/landing-[a-f0-9]{8}\.css$/)
    const landingCss = read(landingOut, cssFiles[0]!)
    expect(landingCss).toContain('.p-4')
    expect(landingCss).toContain('.hero[data-v-hero]')
    expect(landingCss).toContain('.landing[data-v-landing]')
    expect(read(landingOut, 'landing.html').match(/rel="stylesheet"/g)?.length).toBe(1)
    assertValidStaticLinks(landingFiles, (rel) => read(landingOut, rel))

    const emptyRoot = createTempProject({
      'index.html': `<!doctype html><html><head><title>Empty</title></head><body></body></html>`,
      'src/pages/index.vue': `<template><main>Plain HTML</main></template>`,
      'src/pages/about.vue': `<template><main>About</main></template>`,
    })
    const emptyOut = createTempDir('vst-css-empty-')
    await runBuild({
      root: emptyRoot,
      build: { outDir: emptyOut, emptyOutDir: true },
      plugins: [vueStatic({ navigation: false })],
    })
    const emptyFiles = listFilesRecursive(emptyOut)
    expect(emptyFiles.filter((f) => f.endsWith('.css'))).toEqual([])
    expect(read(emptyOut, 'index.html')).not.toContain('rel="stylesheet"')
    expect(read(emptyOut, 'about.html')).not.toContain('rel="stylesheet"')
  })

  it('keeps root layout CSS in common-[hash].css even when one page imports page-only CSS or reuses a layout component', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>LCP Layering</title></head><body></body></html>`,
      'src/styles/page-only.css': `.editor-only { font-family: monospace; }`,
      'src/components/NavBar.vue': `<template><nav class="nav">Nav</nav></template>
<style scoped>.nav { display: flex; }</style>`,
      'src/pages/layout.vue': `<script setup lang="ts">
import NavBar from '../components/NavBar.vue'
</script>
<template><div class="shell"><NavBar /><slot /></div></template>
<style scoped>.shell { min-height: 100vh; }</style>`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/playground.vue': `<script setup lang="ts">
import '../styles/page-only.css'
import NavBar from '../components/NavBar.vue'
</script>
<template><main class="editor-only"><NavBar />Play</main></template>
<style scoped>.play { padding: 8px; }</style>`,
    })

    const outDir = createTempDir('vst-css-lcp-')
    await runBuild({
      root,
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    const commonFile = files.find((f) => /^assets\/css\/common-[a-f0-9]{8}\.css$/.test(f))
    expect(commonFile).toBeDefined()
    const commonCss = read(outDir, commonFile!)
    expect(commonCss).toContain('.shell[data-v-layout]')
    expect(commonCss).toContain('.nav[data-v-nav-bar]')
    expect(commonCss).not.toContain('.editor-only')

    expect(files.some((f) => /^assets\/css\/pages\/index(?:-[a-f0-9]{8})?\.css$/.test(f))).toBe(
      false,
    )
    const playCssFile = files.find((f) =>
      /^assets\/css\/pages\/playground-[a-f0-9]{8}\.css$/.test(f),
    )
    expect(playCssFile).toBeDefined()
    const playCss = read(outDir, playCssFile!)
    expect(playCss).toContain('.editor-only')
    expect(playCss).toContain('.play[data-v-playground]')
    expect(playCss).not.toContain('.shell[data-v-layout]')
    expect(playCss).not.toContain('.nav[data-v-nav-bar]')

    expect(read(outDir, 'index.html').match(/rel="stylesheet"/g)?.length).toBe(1)
    expect(read(outDir, 'playground.html').match(/rel="stylesheet"/g)?.length).toBe(2)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))
  })

  it('merges site-wide CSS under build.cssCodeSplit: false, isolates index.html global CSS without collision, and preserves component -> page layer order for batch routes', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><link rel="stylesheet" href="./src/global.css" /><title>Single Bundle</title></head><body></body></html>`,
      'src/global.css': `:root { --g: #111; }`,
      'src/components/LateCard.vue': `<template><div class="late-card">Card</div></template>
<style>.late-card { color: green; }</style>`,
      'src/pages/docs/[slug].paths.json': JSON.stringify([
        { params: { slug: 'a' }, props: { label: 'A' } },
        { params: { slug: 'b' }, props: { label: 'B' } },
      ]),
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><article class="batch-page">{{ label }}</article></template>
<style>.batch-page { color: purple; }</style>`,
      'src/pages/z-extra.vue': `<script setup lang="ts">
import LateCard from '../components/LateCard.vue'
</script>
<template><main><LateCard /></main></template>
<style>.z-page { color: navy; }</style>`,
    })

    for (const hash of ['external', 'none', 'all'] as const) {
      const outDir = createTempDir(`vst-css-nosplit-${hash}-`)
      await runBuild({
        root,
        build: { outDir, emptyOutDir: true, cssCodeSplit: false },
        plugins: [vueStatic({ hash })],
      })

      const files = listFilesRecursive(outDir)
      const globalFile = files.find((f) =>
        hash === 'none'
          ? f === 'assets/css/global.css'
          : /^assets\/css\/global-[\w-]+\.css$/.test(f),
      )
      const styleFile = files.find((f) =>
        hash === 'none'
          ? f === 'assets/css/style.css'
          : /^assets\/css\/style-[a-f0-9]{8}\.css$/.test(f),
      )
      expect(globalFile, `Missing global CSS for hash=${hash}`).toBeDefined()
      expect(styleFile, `Missing style CSS for hash=${hash}`).toBeDefined()
      expect(files.filter((f) => f.endsWith('.css')).sort()).toEqual(
        [globalFile!, styleFile!].sort(),
      )

      const merged = read(outDir, styleFile!)
      const compIdx = merged.indexOf('.late-card')
      const batchPageIdx = merged.indexOf('.batch-page')
      expect(compIdx).toBeGreaterThan(-1)
      expect(batchPageIdx).toBeGreaterThan(compIdx)

      const docHtml = read(outDir, 'docs/a.html')
      expect(docHtml).toContain(`../${globalFile}`)
      expect(docHtml).toContain(`../${styleFile}`)
      assertValidStaticLinks(files, (rel) => read(outDir, rel))
    }
  })

  it('strips @charset, hoists external @import (with semicolons in URL) to top, and formats clean /* --- label --- */ sections when cssMinify is false', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Sanitize</title></head><body></body></html>`,
      'src/styles/vendor-fonts.css': `@charset "UTF-8";
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");
.font-demo { font-family: Inter, sans-serif; }`,
      'src/pages/layout.vue': `<template><div class="shell p-2"><slot /></div></template>
<style scoped>.shell { background: white; }</style>`,
      'src/pages/index.vue': `<script setup lang="ts">
import '../styles/vendor-fonts.css'
</script>
<template><main class="font-demo">Home</main></template>
<style scoped>.home { color: #333; }</style>`,
    })

    const rawOut = createTempDir('vst-css-sanitize-raw-')
    const minOut = createTempDir('vst-css-sanitize-min-')

    await runBuild({
      root,
      build: { outDir: rawOut, emptyOutDir: true, cssMinify: false },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })
    const rawCssFile = listFilesRecursive(rawOut).find((f) =>
      /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f),
    )!
    const rawCss = read(rawOut, rawCssFile)
    expect(rawCss).not.toContain('@charset')
    expect(
      rawCss
        .trimStart()
        .startsWith(
          '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");',
        ),
    ).toBe(true)
    expect(rawCss).toContain('\n\n/* --- src/pages/layout.vue --- */\n.shell[data-v-layout]')
    expect(rawCss).toContain('\n\n/* --- src/styles/vendor-fonts.css --- */\n.font-demo')
    expect(rawCss).not.toMatch(/\}\n\/\* ---/)

    await runBuild({
      root,
      build: { outDir: minOut, emptyOutDir: true, cssMinify: true },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic()],
    })
    const minCssFile = listFilesRecursive(minOut).find((f) =>
      /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f),
    )!
    const minCss = read(minOut, minCssFile)
    expect(minCss).not.toContain('@charset')
    expect(
      minCss.startsWith(
        '@import "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap";',
      ) ||
        minCss.startsWith(
          '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");',
        ),
    ).toBe(true)
    expect(minCss).toContain('.font-demo')
  })
})
