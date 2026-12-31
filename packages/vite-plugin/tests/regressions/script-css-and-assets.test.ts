import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createServer } from 'vite'
import { vueStatic } from '../../src/index.js'

const tempDirs: string[] = []

function createTempProject(files: Record<string, string | Uint8Array>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-assets-test-'))
  tempDirs.push(dir)
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    if (typeof content === 'string') {
      fs.writeFileSync(absPath, content, 'utf-8')
    } else {
      fs.writeFileSync(absPath, content)
    }
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('script setup shared CSS, ?raw, ?url, ?inline, and static assets in Vite build & dev', () => {
  it('deduplicates shared script-imported CSS across routes and emits hashed static assets with zero JS', async () => {
    const largePng = new Uint8Array(6000)
    largePng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const tinySvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle r="4"/></svg>'

    const root = createTempProject({
      'index.html': `<!doctype html><html lang="en"><head><title>Assets</title></head><body><div id="app"></div></body></html>`,
      'src/styles/prose.css': `.prose { max-width: 68ch; line-height: 1.75; }`,
      'src/assets/hero.png': largePng,
      'src/assets/tiny.svg': tinySvg,
      'src/components/Demo.vue': `<template><button class="demo">Run</button></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import '@/styles/prose.css'
import heroImg from '@/assets/hero.png'
import tinyInline from '@/assets/tiny.svg'
import tinyUrl from '@/assets/tiny.svg?url'
import heroInline from '@/assets/hero.png?inline'
import demoRaw from '@/components/Demo.vue?raw'
</script>
<template>
  <main class="prose">
    <img class="hero" :src="heroImg" alt="hero" />
    <img class="tiny-inline" :src="tinyInline" alt="tiny-inline" />
    <img class="tiny-url" :src="tinyUrl" alt="tiny-url" />
    <img class="hero-inline" :src="heroInline" alt="hero-inline" />
    <pre><code>{{ demoRaw }}</code></pre>
  </main>
</template>
<style>
main { padding: 16px; }
</style>`,
      'src/pages/docs/guide.vue': `<script setup lang="ts">
import '@/styles/prose.css'
import heroImg from '@/assets/hero.png'
</script>
<template>
  <article class="prose"><img :src="heroImg" alt="guide-hero" /></article>
</template>`,
      'src/pages/about.vue': `<template><section><h1>About</h1></section></template>`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
    })

    const distDir = path.join(root, 'dist')
    const cssDir = path.join(distDir, 'assets/css')
    const commonFile = fs.readdirSync(cssDir).find((f) => /^common-[0-9a-f]{8}\.css$/.test(f))
    expect(commonFile).toBeDefined()
    const commonCss = fs.readFileSync(path.join(cssDir, commonFile!), 'utf-8')
    expect(commonCss).toContain('max-width:68ch')

    const pagesCssDir = path.join(distDir, 'assets/css/pages')
    const indexCssFile = fs.readdirSync(pagesCssDir).find((f) => /^index-[0-9a-f]{8}\.css$/.test(f))
    expect(indexCssFile).toBeDefined()
    expect(fs.existsSync(path.join(pagesCssDir, 'docs'))).toBe(false)
    const indexCss = fs.readFileSync(path.join(pagesCssDir, indexCssFile!), 'utf-8')
    expect(indexCss).toContain('padding:16px')
    expect(indexCss).not.toContain('max-width:68ch')
    expect(fs.existsSync(path.join(distDir, 'assets/css/common.css'))).toBe(false)

    const imagesDir = path.join(distDir, 'assets/images')
    const imageFiles = fs.readdirSync(imagesDir)
    const emittedHero = imageFiles.find((f) => /^hero-[0-9a-f]{8}\.png$/.test(f))
    const emittedTiny = imageFiles.find((f) => /^tiny-[0-9a-f]{8}\.svg$/.test(f))
    expect(emittedHero).toBeDefined()
    expect(emittedTiny).toBeDefined()
    expect(imageFiles).toHaveLength(2)

    const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    const guideHtml = fs.readFileSync(path.join(distDir, 'docs/guide.html'), 'utf-8')
    const aboutHtml = fs.readFileSync(path.join(distDir, 'about.html'), 'utf-8')

    // Shared prose.css deduplicated in common-[hash].css ahead of page CSS, zero stylesheet on unstyled route C
    const commonLinkIdx = indexHtml.indexOf(`href="./assets/css/${commonFile}"`)
    const indexLinkIdx = indexHtml.indexOf(`href="./assets/css/pages/${indexCssFile}"`)
    expect(commonLinkIdx).toBeGreaterThan(-1)
    expect(indexLinkIdx).toBeGreaterThan(commonLinkIdx)
    expect(guideHtml).toContain(`href="../assets/css/${commonFile}"`)
    expect(guideHtml.match(/rel="stylesheet"/g)?.length).toBe(1)
    expect(aboutHtml).not.toContain('rel="stylesheet"')

    // Zero JS emitted across all static routes
    expect(indexHtml).not.toContain('<script')
    expect(guideHtml).not.toContain('<script')
    expect(aboutHtml).not.toContain('<script')

    // Relative asset URLs, inline threshold, ?url override, ?inline override, and ?raw text
    expect(indexHtml).toContain(`src="./assets/images/${emittedHero}"`)
    expect(guideHtml).toContain(`src="../assets/images/${emittedHero}"`)
    expect(indexHtml).toMatch(
      /<img[^>]*src="data:image\/svg\+xml;base64,[^"]+"[^>]*class="tiny-inline"/,
    )
    expect(indexHtml).toMatch(
      new RegExp(`<img[^>]*src="\\./assets/images/${emittedTiny}"[^>]*class="tiny-url"`),
    )
    expect(indexHtml).toMatch(/<img[^>]*src="data:image\/png;base64,[^"]+"[^>]*class="hero-inline"/)
    expect(indexHtml).toContain(
      '&lt;template&gt;&lt;button class=&quot;demo&quot;&gt;Run&lt;/button&gt;&lt;/template&gt;',
    )
  })

  it('serves shared script-imported CSS and native dev asset URLs in vite dev server mode', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html lang="en"><head><title>Dev Assets</title></head><body><div id="app"></div></body></html>`,
      'src/styles/prose.css': `.prose { color: #222; }`,
      'src/assets/banner.png': new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      'src/pages/index.vue': `<script setup lang="ts">
import '@/styles/prose.css'
import banner from '@/assets/banner.png'
import inlineBanner from '@/assets/banner.png?inline'
</script>
<template>
  <main class="prose">
    <img :src="banner" alt="dev-banner" />
    <img :src="inlineBanner" alt="inline-banner" />
  </main>
</template>`,
    })

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      const html = await server.transformIndexHtml('/', rawHtml)
      expect(html).toContain('/__vue-static/assets/css/shared/prose.css')
      expect(html).toContain('src="/src/assets/banner.png"')
      expect(html).toContain('src="data:image/png;base64,iVBORw=="')
    } finally {
      await server.close()
    }
  })

  it('avoids double /sub/sub/ prefixes in vite dev with explicit base and rewrites CSS url() in build & dev', async () => {
    const pngBytes = new Uint8Array(5000)
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const fontBytes = new Uint8Array(5000)
    fontBytes.set([0x77, 0x4f, 0x46, 0x32])

    const root = createTempProject({
      'index.html': `<!doctype html><html lang="en"><head><link rel="icon" href="/favicon.svg" /><link rel="stylesheet" href="/src/styles/base.css" /><title>Base</title></head><body><div id="app"></div></body></html>`,
      'public/favicon.svg': '<svg/>',
      'src/styles/base.css': `body { margin: 0; }`,
      'src/styles/prose.css': `@import './sub/fonts.css';\n.hero-bg { background: url('./bg.png'); }`,
      'src/styles/bg.png': pngBytes,
      'src/styles/sub/fonts.css': `@font-face { font-family: 'Demo'; src: url('./demo.woff2') format('woff2'); }`,
      'src/styles/sub/demo.woff2': fontBytes,
      'src/styles/a/theme.css': `@import './tokens.css';`,
      'src/styles/a/tokens.css': `:root { --t: #111; }`,
      'src/styles/b/theme.css': `@import './tokens.css';`,
      'src/styles/b/tokens.css': `:root { --t: #222; }`,
      'src/assets/a/logo.png': pngBytes,
      'src/assets/b/logo.png': pngBytes,
      'node_modules/style-cond-pkg/package.json': JSON.stringify({
        name: 'style-cond-pkg',
        exports: { './reset.css': { style: './dist/reset.css' } },
      }),
      'node_modules/style-cond-pkg/dist/reset.css': `.pkg-reset { margin: 0; }`,
      'src/pages/index.vue': `<script setup lang="ts">
import 'style-cond-pkg/reset.css'
import '@/styles/prose.css'
import '@/styles/a/theme.css'
import '@/styles/b/theme.css'
import logoA from '@/assets/a/logo.png'
import logoB from '@/assets/b/logo.png'
</script>
<template>
  <main class="hero-bg pkg-reset">
    <img :src="logoA" alt="a" />
    <img :src="logoB" alt="b" />
  </main>
</template>`,
      'src/pages/first.vue': `<script setup lang="ts">
import '@/styles/a/theme.css'
</script>
<template><section>First</section></template>`,
      'src/pages/second.vue': `<script setup lang="ts">
import '@/styles/b/theme.css'
</script>
<template><section>Second</section></template>`,
    })

    // 1. Build mode: CSS url() rewritten & emitted, cross-page shared CSS deduplicated by sourceFile, identical assets deduplicated
    await build({
      root,
      base: '/sub/',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
    })

    const distDir = path.join(root, 'dist')
    const pagesCssDir = path.join(distDir, 'assets/css/pages')
    const findPageCss = (stem: string) =>
      fs.readdirSync(pagesCssDir).find((f) => new RegExp(`^${stem}-[0-9a-f]{8}\\.css$`).test(f))!
    const indexCss = fs.readFileSync(path.join(pagesCssDir, findPageCss('index')), 'utf-8')
    expect(indexCss).toMatch(/url\(\.\.\/\.\.\/images\/bg-[0-9a-f]{8}\.png\)/)
    expect(indexCss).toMatch(/url\(\.\.\/\.\.\/fonts\/demo-[0-9a-f]{8}\.woff2\)/)
    expect(indexCss).toContain('.pkg-reset')
    expect(indexCss).toContain('--t:#222')
    expect(fs.readdirSync(path.join(distDir, 'assets/fonts')).some((f) => /^demo-/.test(f))).toBe(
      true,
    )

    // Identical bytes across src/assets/a/logo.png & src/assets/b/logo.png share one emitted file
    const logoFiles = fs
      .readdirSync(path.join(distDir, 'assets/images'))
      .filter((f) => f.startsWith('logo-'))
    expect(logoFiles).toHaveLength(1)

    // Same-basename shared CSS (a/theme.css vs b/theme.css) stay distinct via sourceFile fingerprint
    const firstCssFile = findPageCss('first')
    const secondCssFile = findPageCss('second')
    const firstCss = fs.readFileSync(path.join(pagesCssDir, firstCssFile), 'utf-8')
    const secondCss = fs.readFileSync(path.join(pagesCssDir, secondCssFile), 'utf-8')
    expect(firstCss).toContain('--t:#111')
    expect(firstCss).not.toContain('--t:#222')
    expect(secondCss).toContain('--t:#222')
    expect(secondCss).not.toContain('--t:#111')
    expect(fs.readFileSync(path.join(distDir, 'second.html'), 'utf-8')).toContain(
      `/sub/assets/css/pages/${secondCssFile}`,
    )

    // 2. Dev mode with base: '/sub/': NO double '/sub/sub/' prefix
    const server = await createServer({
      root,
      base: '/sub/',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      const devHtml = await server.transformIndexHtml('/sub/', rawHtml)
      expect(devHtml).not.toContain('/sub/sub/')
      expect(devHtml).toContain('href="/sub/favicon.svg"')
      expect(devHtml).toContain('href="/sub/src/styles/base.css"')
      expect(devHtml).toContain('href="/sub/__vue-static/assets/css/shared/prose.css"')
      expect(devHtml).toContain('src="/sub/src/assets/a/logo.png"')
    } finally {
      await server.close()
    }

    // 3. Dev mode with absolute CDN URL base: Vite normalizes dev base to pathname ('/app/'), not CDN origin
    const cdnDevServer = await createServer({
      root,
      base: 'https://cdn.example.com/app/',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [vueStatic({ navigation: false })],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })

    try {
      const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      const devHtml = await cdnDevServer.transformIndexHtml('/app/', rawHtml)
      expect(devHtml).not.toContain('https://cdn.example.com')
      expect(devHtml).not.toContain('/app/app/')
      expect(devHtml).toContain('href="/app/favicon.svg"')
      expect(devHtml).toContain('src="/app/src/assets/a/logo.png"')
    } finally {
      await cdnDevServer.close()
    }
  })
})
