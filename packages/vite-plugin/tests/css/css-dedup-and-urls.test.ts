import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { extractTopLevelAtRules } from '../../src/assets/css/at-rules.js'
import { resolveLayoutAssetFileName } from '../../src/assets/post-process.js'
import { vueStatic } from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('production CSS deduplication, cross-depth url() rewriting, batch variants, and single-hash invariant', () => {
  it('deduplicates identical remainders across different directory depths into readable shared.css with valid url() paths and avoids double hashing under hash: all', async () => {
    const pngBytes = new Uint8Array(5000)
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Cross Depth</title></head><body></body></html>`,
      'src/assets/pattern.png': pngBytes,
      'src/components/Banner.vue': `<template><div class="banner">Banner</div></template>
<style scoped>.banner { background: url('../assets/pattern.png'); }</style>`,
      'src/pages/index.vue': `<template><main>Home</main></template>
<style scoped>.home { color: #111; }</style>`,
      'src/pages/about.vue': `<script setup lang="ts">
import Banner from '../components/Banner.vue'
</script>
<template><main><Banner /></main></template>`,
      'src/pages/docs/nested/guide.vue': `<script setup lang="ts">
import Banner from '../../../components/Banner.vue'
</script>
<template><article><Banner /></article></template>`,
    })

    const extOut = createTempDir('vst-css-depth-ext-')
    await runBuild({
      root,
      build: { outDir: extOut, emptyOutDir: true },
      plugins: [vueStatic({ hash: 'external', navigation: false })],
    })

    const extFiles = listFilesRecursive(extOut)
    const sharedCss = 'assets/css/pages/shared.css'
    expect(extFiles).toContain(sharedCss)
    expect(extFiles.some((f) => /^assets\/css\/pages\/shared-[a-f0-9]{8}\.css$/.test(f))).toBe(
      false,
    )
    expect(extFiles).not.toContain('assets/css/pages/about.css')
    expect(extFiles).not.toContain('assets/css/pages/docs/nested/guide.css')

    const cssText = read(extOut, sharedCss)
    expect(cssText).toMatch(/url\(\.\.\/\.\.\/images\/pattern-[a-f0-9]{8}\.png\)/)

    const aboutHtml = read(extOut, 'about.html')
    const guideHtml = read(extOut, 'docs/nested/guide.html')
    expect(aboutHtml).toContain(`./${sharedCss}`)
    expect(guideHtml).toContain(`../../${sharedCss}`)
    assertValidStaticLinks(extFiles, (rel) => read(extOut, rel))

    const allOut = createTempDir('vst-css-depth-all-')
    await runBuild({
      root,
      build: { outDir: allOut, emptyOutDir: true },
      plugins: [vueStatic({ hash: 'all', navigation: false })],
    })
    const allFiles = listFilesRecursive(allOut)
    const allShared = allFiles.filter((f) => f.startsWith('assets/css/pages/shared-'))
    expect(allShared).toHaveLength(1)
    // Single 8-char content hash, strictly NO double hash like shared-aaaaaaaa-bbbbbbbb.css
    expect(allShared[0]).toMatch(/^assets\/css\/pages\/shared-[a-f0-9]{8}\.css$/)
    assertValidStaticLinks(allFiles, (rel) => read(allOut, rel))
  })

  it('names batch route CSS buckets by size (largest -> batchSlug.css, multi-page variant -> batchSlug-2.css, single-page variant -> pagePrefix.css) and guards against static-page collisions and double hashes', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Batch Variants</title></head><body></body></html>`,
      'src/components/AlphaDemo.vue': `<template><div class="alpha">A</div></template>
<style scoped>.alpha { color: #e11d48; }</style>`,
      'src/components/SoloDemo.vue': `<template><div class="solo">S</div></template>
<style scoped>.solo { color: #059669; }</style>`,
      'src/pages/index.vue': `<template><main>Home</main></template>`,
      'src/pages/docs/[slug].paths.json': JSON.stringify([
        { params: { slug: 'p1' }, props: { kind: 'plain' } },
        { params: { slug: 'p2' }, props: { kind: 'plain' } },
        { params: { slug: 'p3' }, props: { kind: 'plain' } },
        { params: { slug: 'a1' }, props: { kind: 'alpha' } },
        { params: { slug: 'a2' }, props: { kind: 'alpha' } },
        { params: { slug: 'solo' }, props: { kind: 'solo' } },
      ]),
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
import AlphaDemo from '../../components/AlphaDemo.vue'
import SoloDemo from '../../components/SoloDemo.vue'
const { kind } = defineProps<{ kind: string }>()
</script>
<template>
  <article class="doc-entry">
    <AlphaDemo v-if="kind === 'alpha'" />
    <SoloDemo v-if="kind === 'solo'" />
  </article>
</template>
<style scoped>.doc-entry { padding: 12px; }</style>`,
    })

    const extOut = createTempDir('vst-css-batch-ext-')
    await runBuild({
      root,
      build: { outDir: extOut, emptyOutDir: true },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const extFiles = listFilesRecursive(extOut)
    expect(extFiles).toContain('assets/css/pages/docs-slug.css')
    expect(extFiles).toContain('assets/css/pages/docs/solo.css')
    const variantFile = 'assets/css/pages/docs-slug-2.css'
    expect(extFiles).toContain(variantFile)
    expect(extFiles.some((f) => /^assets\/css\/pages\/docs-slug-[a-f0-9]{8}\.css$/.test(f))).toBe(
      false,
    )
    expect(extFiles).not.toContain('assets/css/pages/docs/p1.css')
    expect(extFiles).not.toContain('assets/css/pages/docs/a1.css')

    expect(read(extOut, 'docs/p1.html')).toContain('../assets/css/pages/docs-slug.css')
    expect(read(extOut, 'docs/p3.html')).toContain('../assets/css/pages/docs-slug.css')
    expect(read(extOut, 'docs/a1.html')).toContain(`../${variantFile}`)
    expect(read(extOut, 'docs/a2.html')).toContain(`../${variantFile}`)
    expect(read(extOut, 'docs/solo.html')).toContain('../assets/css/pages/docs/solo.css')
    expect(read(extOut, variantFile)).toContain('.alpha[data-v-alpha-demo]')
    expect(read(extOut, 'assets/css/pages/docs/solo.css')).toContain('.solo[data-v-solo-demo]')
    assertValidStaticLinks(extFiles, (rel) => read(extOut, rel))

    const allOut = createTempDir('vst-css-batch-all-')
    await runBuild({
      root,
      build: { outDir: allOut, emptyOutDir: true },
      plugins: [vueStatic({ hash: 'all' })],
    })
    const allFiles = listFilesRecursive(allOut)
    const batchHashed = allFiles.filter((f) => f.startsWith('assets/css/pages/docs-slug-'))
    expect(batchHashed).toHaveLength(2)
    for (const f of batchHashed) {
      expect(f).toMatch(/^assets\/css\/pages\/docs-slug-[a-f0-9]{8}\.css$/)
    }
    assertValidStaticLinks(allFiles, (rel) => read(allOut, rel))
  })

  it('avoids path collisions when a static page shares the batchSlug name', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Collision Guard</title></head><body></body></html>`,
      'src/pages/docs-slug.vue': `<template><main class="static-hit">Static</main></template>
<style scoped>.static-hit { color: #f59e0b; }</style>`,
      'src/pages/docs/[slug].paths.json': JSON.stringify([
        { params: { slug: 'x' }, props: { title: 'X' } },
        { params: { slug: 'y' }, props: { title: 'Y' } },
      ]),
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><article class="batch-hit">{{ title }}</article></template>
<style scoped>.batch-hit { color: #6366f1; }</style>`,
    })

    const outDir = createTempDir('vst-css-batch-collide-')
    await runBuild({
      root,
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ hash: 'external', navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    expect(files).toContain('assets/css/pages/docs-slug.css')
    const disambiguatedBatch = 'assets/css/pages/docs-slug-2.css'
    expect(files).toContain(disambiguatedBatch)
    expect(read(outDir, 'assets/css/pages/docs-slug.css')).toContain('.static-hit')
    expect(read(outDir, disambiguatedBatch)).toContain('.batch-hit')
    expect(read(outDir, 'docs-slug.html')).toContain('./assets/css/pages/docs-slug.css')
    expect(read(outDir, 'docs/x.html')).toContain(`../${disambiguatedBatch}`)
    expect(read(outDir, 'docs/y.html')).toContain(`../${disambiguatedBatch}`)
    assertValidStaticLinks(files, (rel) => read(outDir, rel))
  })

  it('extractTopLevelAtRules handles UnoCSS backslash-escaped selectors, trailing semicolon-less rules, and strings/comments', () => {
    const sample = `
@charset "UTF-8";
/* @import url("https://ignored.example/comment.css"); */
.before\\:content-\\[\\'\\'\\]::before{content:'';}
.escaped\\{brace\\}\\@import{color:blue;}
@import url("https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;600&display=swap");
@import 'https://cdn.example.com/base.css' layer(base);
.demo::before { content: "@charset 'UTF-8'; @import 'fake.css';"; }
@media screen { .inner { color: red; } }
@import url("https://cdn.example.com/eof-no-semi.css")`
    const { imports, body } = extractTopLevelAtRules(sample)
    expect(imports).toEqual([
      '@import url("https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;600&display=swap");',
      "@import 'https://cdn.example.com/base.css' layer(base);",
      '@import url("https://cdn.example.com/eof-no-semi.css");',
    ])
    expect(body).not.toContain('@charset "UTF-8";')
    expect(body).toContain(".before\\:content-\\[\\'\\'\\]::before{content:'';}")
    expect(body).toContain('.escaped\\{brace\\}\\@import{color:blue;}')
    expect(body).toContain('/* @import url("https://ignored.example/comment.css"); */')
    expect(body).toContain(`content: "@charset 'UTF-8'; @import 'fake.css';"`)
    expect(body).toContain('@media screen { .inner { color: red; } }')

    const eofCharset = extractTopLevelAtRules('.a{color:red}\n@charset "UTF-8"')
    expect(eofCharset.imports).toEqual([])
    expect(eofCharset.body.trim()).toBe('.a{color:red}')

    expect(resolveLayoutAssetFileName({ name: 'sub\\style.css' }, 'none', false)).toBe(
      'assets/css/global.css',
    )
    expect(resolveLayoutAssetFileName({ name: 'sub\\style.css' }, 'external', false)).toBe(
      'assets/css/global-[hash][extname]',
    )
  })

  it('rewrites relative CSS url(...) assets when css.transformer is lightningcss', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body></body></html>',
      'src/assets/dot.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8">' +
        '<!-- '.repeat(900) +
        '--><circle cx="4" cy="4" r="3"/></svg>',
      'src/pages/index.vue': `<template><div class="hero">ok</div></template>
<style scoped>.hero { background-image: url('../assets/dot.svg'); }</style>`,
    })

    const outDir = createTempDir('vst-css-lightning-url-')
    await runBuild({
      root,
      css: { transformer: 'lightningcss' },
      build: { outDir, emptyOutDir: true, cssMinify: false },
      plugins: [vueStatic({ navigation: false })],
    })

    const files = listFilesRecursive(outDir)
    const emittedSvg = files.find((f) => f.startsWith('assets/images/dot-') && f.endsWith('.svg'))
    const indexCss = files.find((f) => /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f))
    expect(emittedSvg).toBeTruthy()
    expect(indexCss).toBeTruthy()
    const css = read(outDir, indexCss!)
    expect(css).toContain(`../../images/${emittedSvg!.slice('assets/images/'.length)}`)
    expect(css).not.toContain('../assets/dot.svg')
  })
})
