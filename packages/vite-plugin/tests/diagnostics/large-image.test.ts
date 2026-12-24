import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { build } from 'vite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { scanImageDir } from '../../src/assets/report/media/large-image.js'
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

function createLargePageScriptProject(): string {
  const payload = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    slug: `issue-${i + 1}`,
    body: `Item ${i + 1}: ${'x'.repeat(420)}`,
  }))
  return createTempProject({
    'index.html': '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
    'src/data/issues.ts': `export const SEED_ISSUES = ${JSON.stringify(payload)}
export function filterIssues(list: typeof SEED_ISSUES, q: string) {
  return list.filter((item) => item.body.includes(q))
}
`,
    'src/pages/archive.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import { SEED_ISSUES, filterIssues } from '../data/issues'
const q = ref('')
const filtered = computed(() => filterIssues(SEED_ISSUES, q.value))
</script>
<template>
  <main>
    <input v-model="q" />
    <p>{{ filtered.length }}</p>
  </main>
</template>`,
    'src/pages/about.vue': '<template><main><h1>About</h1></main></template>',
  })
}

describe('[LARGE_PAGE_SCRIPT] in vite build and checkSite({ full: true })', () => {
  it('warns in both vite build and checkSite({ full: true }), honors threshold and rules', async () => {
    const root = createLargePageScriptProject()
    const buildDiags: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist-build'), emptyOutDir: true },
      plugins: [vueStatic({ onDiagnostic: (d) => buildDiags.push(d) })],
    })

    const buildPageHits = buildDiags.filter((d) => d.code === 'LARGE_PAGE_SCRIPT')
    expect(buildPageHits).toHaveLength(1)
    expect(buildPageHits[0]!.severity).toBe('warn')
    expect(buildPageHits[0]!.message).toContain('archive.html')
    expect(buildPageHits[0]!.hint).toContain('largePageScriptThreshold')

    const buildInlineHits = buildDiags.filter((d) => d.code === 'LARGE_INLINE_DATA')
    expect(buildInlineHits).toHaveLength(1)

    const raisedDiags: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist-high'), emptyOutDir: true },
      plugins: [
        vueStatic({
          largePageScriptThreshold: 256 * 1024,
          onDiagnostic: (d) => raisedDiags.push(d),
        }),
      ],
    })
    expect(raisedDiags.some((d) => d.code === 'LARGE_PAGE_SCRIPT')).toBe(false)

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        build: { outDir: path.join(root, 'dist-err'), emptyOutDir: true },
        plugins: [vueStatic({ diagnostics: { rules: { LARGE_PAGE_SCRIPT: 'error' } } })],
      }),
    ).rejects.toThrow(/LARGE_PAGE_SCRIPT/)

    const full = await checkSite({ root, configFile: false, full: true })
    const checkHits = full.diagnostics.filter((d) => d.code === 'LARGE_PAGE_SCRIPT')
    expect(checkHits).toHaveLength(1)
    expect(checkHits[0]!.severity).toBe('warn')
    expect(checkHits[0]!.message).toContain('archive.html')

    const strictCheck = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { diagnostics: { rules: { LARGE_PAGE_SCRIPT: 'error' } } },
    })
    expect(strictCheck.ok).toBe(false)
    expect(strictCheck.diagnostics.some((d) => d.code === 'LARGE_PAGE_SCRIPT')).toBe(true)

    const offCheck = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { diagnostics: { rules: { LARGE_PAGE_SCRIPT: 'off' } } },
    })
    expect(offCheck.diagnostics.some((d) => d.code === 'LARGE_PAGE_SCRIPT')).toBe(false)
  }, 30000)

  it('tracks transitive local imports and skips tree-shaken dead exports in checkSite({ full: true })', async () => {
    const payload = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      body: `Entry ${i + 1}: ${'y'.repeat(420)}`,
    }))
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body><div id="app"></div></body></html>',
      'src/data/catalog.ts': `export const $BIG_CATALOG = ${JSON.stringify(payload)}
export function matchCatalog(q: string) { return $BIG_CATALOG.filter((x) => x.body.includes(q)) }
export function searchCount(q: string) { return matchCatalog(q).length }
export function slugify(s: string) { return s.toLowerCase().trim() }
`,
      'src/composables/useSearch.ts': `import { computed, ref } from 'vite-plugin-vue-static'
import { searchCount } from '../data/catalog'
export function useSearch() {
  const q = ref('')
  const count = computed(() => searchCount(q.value))
  return { q, count }
}
`,
      'src/pages/transitive.vue': `<script setup lang="ts">
import { useSearch } from '../composables/useSearch'
const { q, count } = useSearch()
</script>
<template><input v-model="q" /><p>{{ count }}</p></template>`,
      'src/pages/tree-shaken.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { $BIG_CATALOG, slugify } from '../data/catalog'
const total = $BIG_CATALOG.length
const out = ref('')
function run() { out.value = slugify(' Hello ') }
</script>
<template><p>{{ total }}</p><button @click="run">{{ out }}</button></template>`,
    })
    const full = await checkSite({ root, configFile: false, full: true })
    const hits = full.diagnostics.filter((d) => d.code === 'LARGE_PAGE_SCRIPT')
    expect(hits).toHaveLength(1)
    expect(hits[0]!.message).toContain('transitive.html')
    expect(hits[0]!.message).not.toContain('tree-shaken.html')
  }, 30000)

  it('skips images deleted mid-scan without throwing ENOENT', () => {
    const root = createImageProject()
    const pubDir = path.join(root, 'public')
    const realStatSync = fs.statSync
    const spy = vi.spyOn(fs, 'statSync').mockImplementation((p, opts) => {
      if (String(p).endsWith('banner.jpg')) {
        const err = new Error('ENOENT') as NodeJS.ErrnoException
        err.code = 'ENOENT'
        throw err
      }
      return realStatSync(p, opts)
    })
    try {
      expect(() => scanImageDir(pubDir, root, 1024)).not.toThrow()
      expect(scanImageDir(pubDir, root, 1024)).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })
})
