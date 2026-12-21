import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { checkSite } from '../../src/cli/check.js'
import { vueStatic } from '../../src/index.js'
import type { VueStaticPluginOptions } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

const BIG = 600 * 1024
const SMALL = 10 * 1024

function createImageProject(): string {
  const root = createTempProject({
    'index.html': '<!doctype html><html><head><title>Img</title></head><body></body></html>',
    'src/styles/hero.css': `.hero { background: url('../assets/hero.png'); }\n.icon { background: url('../assets/small.png'); }\n`,
    'src/pages/index.vue': `<script setup lang="ts">
import '@/styles/hero.css'
</script>
<template><main class="hero">Images</main></template>
`,
  })
  const write = (rel: string, size: number): void => {
    const abs = path.join(root, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, Buffer.alloc(size, 7))
  }
  write('src/assets/hero.png', BIG)
  write('src/assets/small.png', SMALL)
  write('public/banner.jpg', BIG * 2)
  return root
}

async function buildWith(
  root: string,
  options: VueStaticPluginOptions = {},
): Promise<CompileDiagnostic[]> {
  const collected: CompileDiagnostic[] = []
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': path.join(root, 'src') } },
    build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
    plugins: [vueStatic({ ...options, onDiagnostic: (d) => collected.push(d) })],
  })
  return collected.filter((d) => d.code === 'LARGE_IMAGE_ASSET')
}

describe('[LARGE_IMAGE_ASSET] in vite build', () => {
  it('warns for emitted bundle images and public/ images with size and actionable hint', async () => {
    const diags = await buildWith(createImageProject())
    expect(diags).toHaveLength(2)
    const bundleHit = diags.find((d) => d.message.includes('hero'))!
    const publicHit = diags.find((d) => d.message.includes('banner.jpg'))!
    expect(bundleHit.severity).toBe('warn')
    expect(bundleHit.message).toMatch(/600\.00 KB/)
    expect(publicHit.message).toMatch(/1\.17 MB/)
    expect(publicHit.hint).toMatch(/WebP\/AVIF/)
    expect(publicHit.hint).toMatch(/width\/height/)
    expect(publicHit.hint).toMatch(/loading="lazy"/)
    expect(diags.some((d) => d.message.includes('small'))).toBe(false)
  }, 30000)

  it('honors largeImageThreshold', async () => {
    const diags = await buildWith(createImageProject(), { largeImageThreshold: 5 * 1024 * 1024 })
    expect(diags).toHaveLength(0)
  }, 30000)

  it("supports diagnostics.rules LARGE_IMAGE_ASSET 'off' and 'error'", async () => {
    const root = createImageProject()
    expect(
      await buildWith(root, { diagnostics: { rules: { LARGE_IMAGE_ASSET: 'off' } } }),
    ).toHaveLength(0)

    const seen: CompileDiagnostic[] = []
    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        resolve: { alias: { '@': path.join(root, 'src') } },
        build: { outDir: path.join(root, 'dist-err'), emptyOutDir: true },
        plugins: [
          vueStatic({
            diagnostics: { rules: { LARGE_IMAGE_ASSET: 'error' } },
            onDiagnostic: (d) => seen.push(d),
          }),
        ],
      }),
    ).rejects.toThrow(/LARGE_IMAGE_ASSET/)
    expect(seen.every((d) => d.severity === 'error')).toBe(true)
  }, 30000)
})

describe('[LARGE_IMAGE_ASSET] in checkSite({ full: true })', () => {
  it('reports public/ and src/ images in full mode only', async () => {
    const root = createImageProject()
    const full = await checkSite({ root, configFile: false, full: true })
    const hits = full.diagnostics.filter((d) => d.code === 'LARGE_IMAGE_ASSET')
    expect(hits.map((d) => path.basename(d.file)).sort()).toEqual(['banner.jpg', 'hero.png'])
    expect(hits.every((d) => d.severity === 'warn' && d.hint?.includes('WebP/AVIF'))).toBe(true)
    expect(full.ok).toBe(true)

    const fast = await checkSite({ root, configFile: false })
    expect(fast.diagnostics.some((d) => d.code === 'LARGE_IMAGE_ASSET')).toBe(false)
  }, 30000)

  it("supports diagnostics.rules 'off' and 'error'", async () => {
    const root = createImageProject()
    const off = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { diagnostics: { rules: { LARGE_IMAGE_ASSET: 'off' } } },
    })
    expect(off.diagnostics.some((d) => d.code === 'LARGE_IMAGE_ASSET')).toBe(false)

    const strict = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { diagnostics: { rules: { LARGE_IMAGE_ASSET: 'error' } } },
    })
    expect(strict.ok).toBe(false)
    expect(strict.errorCount).toBe(2)
  }, 30000)
})
