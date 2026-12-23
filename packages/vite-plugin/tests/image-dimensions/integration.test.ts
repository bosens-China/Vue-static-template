import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { markdown } from '../../../markdown/src/index.js'
import { checkSite } from '../../src/cli/check.js'
import { inspectSite } from '../../src/dev/devtools/site.js'
import { vueStatic } from '../../src/index.js'

const tempDirs: string[] = []

function makeProject(files: Record<string, string | Buffer>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-img-e2e-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    if (typeof content === 'string') fs.writeFileSync(abs, content, 'utf-8')
    else fs.writeFileSync(abs, content)
  }
  return dir
}

function makePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0)
  buf.writeUInt32BE(13, 8)
  buf.write('IHDR', 12, 'ascii')
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

const SHELL = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Img</title></head><body><!--app-html--></body></html>
`

describe('imageDimensions Vite integration & diagnostics', () => {
  it('leaves output unchanged and emits zero diagnostics by default', async () => {
    const root = makeProject({
      'index.html': SHELL,
      'src/pages/pic.png': makePng(800, 600),
      'src/pages/index.vue': `<script setup lang="ts">
import pic from './pic.png'
</script>
<template><img :src="pic" alt="Pic" /></template>
`,
      'src/pages/guide.md': '![Guide Pic](./pic.png)\n',
    })
    const diags: CompileDiagnostic[] = []
    const outDir = path.join(root, 'dist')
    await build({
      root,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ extensions: [markdown()], onDiagnostic: (d) => diags.push(d) })],
    })
    const indexHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    const guideHtml = fs.readFileSync(path.join(outDir, 'guide.html'), 'utf-8')
    expect(indexHtml).not.toContain('width=')
    expect(indexHtml).not.toContain('height=')
    expect(guideHtml).not.toContain('width=')
    expect(guideHtml).not.toContain('height=')
    expect(diags).toEqual([])
  })

  it('auto-injects width/height in .vue and Markdown when imageDimensions: true', async () => {
    const root = makeProject({
      'index.html': SHELL,
      'src/pages/hero.png': makePng(1200, 630),
      'src/pages/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"></svg>',
      'src/pages/index.vue': `<script setup lang="ts">
import hero from './hero.png'
const extra = { loading: 'lazy' }
</script>
<template>
  <img id="imported" :src="hero" alt="Hero" />
  <img id="literal" src="./logo.svg" alt="Logo" />
  <img id="explicit-both" :src="hero" width="400" height="200" alt="Both" />
  <img id="explicit-w" :src="hero" width="400" alt="OnlyW" />
  <img id="spread" :src="hero" v-bind="extra" alt="Spread" />
  <img id="ext" src="https://example.com/a.png" alt="Ext" />
</template>
`,
      'src/pages/post.md': `![Hero](./hero.png)

<img id="raw-md" src="./logo.svg" alt="Raw"/>
<img id="raw-sized" src="./logo.svg" width="60" alt="Sized" />
`,
    })
    const outDir = path.join(root, 'dist')
    await build({
      root,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic({ imageDimensions: true, extensions: [markdown()] })],
    })
    const indexHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    expect(indexHtml).toMatch(/id="imported"[^>]*width="1200"[^>]*height="630"/)
    expect(indexHtml).toMatch(/id="literal"[^>]*width="120"[^>]*height="40"/)
    expect(indexHtml).toMatch(/id="explicit-both"[^>]*width="400"[^>]*height="200"/)
    expect(indexHtml).toMatch(/id="explicit-w"[^>]*width="400"/)
    expect(indexHtml).not.toMatch(/id="explicit-w"[^>]*height=/)
    expect(indexHtml).not.toMatch(/id="spread"[^>]*width=/)
    expect(indexHtml).not.toMatch(/id="ext"[^>]*width=/)

    const postHtml = fs.readFileSync(path.join(outDir, 'post.html'), 'utf-8')
    expect(postHtml).toMatch(/<img[^>]*alt="Hero"[^>]*width="1200"[^>]*height="630"/)
    expect(postHtml).toMatch(/id="raw-md"[^>]*width="120"[^>]*height="40"/)
    expect(postHtml).toMatch(/id="raw-sized"[^>]*width="60"/)
    expect(postHtml).not.toMatch(/id="raw-sized"[^>]*height=/)
  })

  it('supports MISSING_IMAGE_DIMENSIONS and OVERSIZED_IMAGE_DIMENSIONS rules (warn/error/off)', async () => {
    const root = makeProject({
      'index.html': SHELL,
      'src/pages/huge.png': makePng(5000, 3000),
      'src/pages/index.vue': `<script setup lang="ts">
import huge from './huge.png'
</script>
<template><img :src="huge" alt="Huge" /></template>
`,
    })
    const diags: CompileDiagnostic[] = []
    await build({
      root,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
      plugins: [
        vueStatic({
          diagnostics: {
            rules: { MISSING_IMAGE_DIMENSIONS: 'warn', OVERSIZED_IMAGE_DIMENSIONS: 'warn' },
          },
          onDiagnostic: (d) => diags.push(d),
        }),
      ],
    })
    expect(diags.map((d) => d.code).sort()).toEqual([
      'MISSING_IMAGE_DIMENSIONS',
      'OVERSIZED_IMAGE_DIMENSIONS',
    ])
    expect(diags.find((d) => d.code === 'OVERSIZED_IMAGE_DIMENSIONS')?.message).toContain(
      '5000x3000',
    )

    // With error severity, build fails cleanly.
    await expect(
      build({
        root,
        logLevel: 'silent',
        build: { outDir: path.join(root, 'dist2'), emptyOutDir: true },
        plugins: [vueStatic({ diagnostics: { rules: { MISSING_IMAGE_DIMENSIONS: 'error' } } })],
      }),
    ).rejects.toThrow(/MISSING_IMAGE_DIMENSIONS/)
  })

  it('auto-fills public/ root-relative images (with base stripping and traversal guard) in .vue and Markdown without failing MISSING_IMAGE_DIMENSIONS', async () => {
    const root = makeProject({
      'index.html': SHELL,
      'secret.png': makePng(999, 888),
      'public/hero.png': makePng(1280, 720),
      'public/banner.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"></svg>',
      'src/pages/index.vue': `<template>
  <img id="pub-root" src="/hero.png" alt="Hero" />
  <img id="pub-base" src="/docs/banner.svg" alt="Banner" />
  <img id="traversal" src="/../secret.png" width="10" height="10" alt="Blocked" />
</template>
`,
      'src/pages/post.md': `![Hero](/hero.png)

<img id="md-base" src="/docs/banner.svg" alt="Banner" />
`,
    })
    const outDir = path.join(root, 'dist')
    await build({
      root,
      base: '/docs/',
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [
        vueStatic({
          imageDimensions: true,
          extensions: [markdown()],
          diagnostics: { rules: { MISSING_IMAGE_DIMENSIONS: 'error' } },
        }),
      ],
    })
    const indexHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf-8')
    expect(indexHtml).toMatch(
      /id="pub-root"[^>]*src="\/hero\.png"[^>]*width="1280"[^>]*height="720"/,
    )
    expect(indexHtml).toMatch(
      /id="pub-base"[^>]*src="\/docs\/banner\.svg"[^>]*width="240"[^>]*height="60"/,
    )
    expect(indexHtml).toMatch(/id="traversal"[^>]*width="10"[^>]*height="10"/)

    const postHtml = fs.readFileSync(path.join(outDir, 'post.html'), 'utf-8')
    expect(postHtml).toMatch(
      /<img[^>]*src="\/hero\.png"[^>]*alt="Hero"[^>]*width="1280"[^>]*height="720"/,
    )
    expect(postHtml).toMatch(
      /id="md-base"[^>]*src="\/docs\/banner\.svg"[^>]*width="240"[^>]*height="60"/,
    )
  })

  it('wires resolveImageDimensions in checkSite({ full: true }) and inspectSite() and audits image dimension rules in check --full', async () => {
    const root = makeProject({
      'index.html': SHELL,
      'public/hero.png': makePng(1000, 500),
      'src/pages/huge.png': makePng(5000, 3000),
      'src/pages/index.vue': `<script setup lang="ts">
import huge from './huge.png'
</script>
<template>
  <img src="/hero.png" alt="Hero" />
  <img :src="huge" alt="Huge" />
</template>
`,
    })

    // Without imageDimensions, checkSite({ full: true }) reports MISSING_IMAGE_DIMENSIONS as error
    const missingRes = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        diagnostics: {
          rules: { MISSING_IMAGE_DIMENSIONS: 'error', OVERSIZED_IMAGE_DIMENSIONS: 'warn' },
        },
      },
    })
    expect(missingRes.ok).toBe(false)
    expect(missingRes.diagnostics.some((d) => d.code === 'MISSING_IMAGE_DIMENSIONS')).toBe(true)
    expect(missingRes.diagnostics.some((d) => d.code === 'OVERSIZED_IMAGE_DIMENSIONS')).toBe(true)

    // With imageDimensions: true, checkSite({ full: true }) auto-fills both src and public images
    const filledRes = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        imageDimensions: true,
        diagnostics: {
          rules: { MISSING_IMAGE_DIMENSIONS: 'error', OVERSIZED_IMAGE_DIMENSIONS: 'warn' },
        },
      },
    })
    expect(filledRes.ok).toBe(true)
    expect(filledRes.diagnostics.some((d) => d.code === 'MISSING_IMAGE_DIMENSIONS')).toBe(false)
    expect(filledRes.diagnostics.some((d) => d.code === 'OVERSIZED_IMAGE_DIMENSIONS')).toBe(true)

    // inspectSite() also reflects auto-injected width/height bytes
    const inspectOff = await inspectSite({
      root,
      configFile: false,
      pluginOptions: { imageDimensions: false },
    })
    const inspectOn = await inspectSite({
      root,
      configFile: false,
      pluginOptions: { imageDimensions: true },
    })
    expect(inspectOn.pages[0]!.htmlBytes).toBeGreaterThan(inspectOff.pages[0]!.htmlBytes)
  })
})
