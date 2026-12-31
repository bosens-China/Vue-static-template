import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import vueStatic from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(() => {
  cleanup()
})

describe('vite-plugin-vue-static dogfooding fixes (DF-01, DF-02, DF-11)', () => {
  it('bundles external .ts utils into assets/js/utils/, isolates multi-page static v-if component variants, and resolves relative @import CSS in build + dev', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><meta charset="utf-8"><title>Test</title></head><body><div id="app"></div></body></html>`,
      'tokens.css': `:root { --ui-blue: #2a80eb; }\nhtml.dark { --ui-page-bg: #111827; }\n`,
      'src/utils/range.ts': `export function clampRangeValue(v: number): number { return Math.min(100, Math.max(0, v)) }\n`,
      'src/components/DemoShowcase.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { clampRangeValue } from '../utils/range'
const { slug } = defineProps<{ slug: string }>()
const value = ref(50)
const note = ref('hi')
function bump() { value.value = clampRangeValue(value.value + 30) }
</script>
<template>
  <div v-if="slug === 'alpha'" class="demo-alpha"><button @click="bump">Alpha: {{ value }}</button></div>
  <div v-else class="demo-beta"><input v-model="note" /><p :data-val="value">{{ note }}</p><button @click="bump">Beta</button></div>
</template>`,
      'src/components/DemoWrapper.vue': `<script setup lang="ts">
import DemoShowcase from './DemoShowcase.vue'
const { slug } = defineProps<{ slug: string }>()
</script>
<template><section class="wrap"><DemoShowcase :slug="slug" /></section></template>`,
      'src/pages/deep/sub/layout.vue': `<template><div class="shell"><slot /></div></template>
<style>
@import '../../../../tokens.css';
.shell { color: var(--ui-blue); }
</style>`,
      'src/pages/deep/sub/[slug].paths.ts': `export default [
  { params: { slug: 'alpha' }, props: { slug: 'alpha' } },
  { params: { slug: 'beta' }, props: { slug: 'beta' } },
]`,
      'src/pages/deep/sub/[slug].vue': `<script setup lang="ts">
import DemoWrapper from '../../../components/DemoWrapper.vue'
const { slug } = defineProps<{ slug: string }>()
</script>
<template><DemoWrapper :slug="slug" /></template>`,
    })

    const dist = path.join(root, 'dist')
    await build({
      root,
      logLevel: 'silent',
      plugins: [vueStatic({ format: false, hash: 'external' })],
      build: { outDir: dist, emptyOutDir: true, cssMinify: false, minify: false },
    })

    const files = listFilesRecursive(dist)
    // DF-01: external .ts helper bundled cleanly in assets/js/utils/
    expect(files).toContain('assets/js/utils/range.js')
    const utilJs = read(dist, 'assets/js/utils/range.js')
    expect(utilJs).toContain('clampRangeValue')

    // DF-02: alpha & beta pages get distinct DemoShowcase AND DemoWrapper sequential variants (zero hex hashes)
    const showcaseFiles = files
      .filter((f) => f.startsWith('assets/js/components/demo-showcase'))
      .sort()
    const wrapperFiles = files
      .filter((f) => f.startsWith('assets/js/components/demo-wrapper'))
      .sort()
    expect(showcaseFiles).toEqual([
      'assets/js/components/demo-showcase-2.js',
      'assets/js/components/demo-showcase.js',
    ])
    expect(wrapperFiles).toEqual([
      'assets/js/components/demo-wrapper-2.js',
      'assets/js/components/demo-wrapper.js',
    ])
    for (const sf of showcaseFiles) {
      const code = read(dist, sf)
      expect(code).not.toContain('const clampRangeValue = void 0')
      expect(code).toContain('../utils/range.js')
    }

    // DF-11 (build): 4-level relative @import '../../../../tokens.css' resolved against real .vue path into common CSS
    const commonCssFile = files.find((f) => /^assets\/css\/common-[a-f0-9]+\.css$/.test(f))!
    expect(commonCssFile).toBeDefined()
    const layoutCss = read(dist, commonCssFile)
    expect(layoutCss).toContain('--ui-blue: #2a80eb')
    expect(layoutCss).toContain('html.dark')

    // DF-02 + DF-11 (dev server): visiting alpha then beta resolves separate variants & inlines @import CSS
    const server = await createServer({
      root,
      logLevel: 'silent',
      plugins: [vueStatic({ format: false })],
      server: { port: 0, host: '127.0.0.1', hmr: false },
    })
    try {
      await server.listen()
      const addr = server.httpServer?.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const origin = `http://127.0.0.1:${port}`

      const alphaHtml = await (await fetch(`${origin}/deep/sub/alpha.html`)).text()
      const betaHtml = await (await fetch(`${origin}/deep/sub/beta.html`)).text()
      expect(alphaHtml).toContain('demo-alpha')
      expect(betaHtml).toContain('demo-beta')

      const alphaScriptMatch = /src="(\/__vue-static\/assets\/js\/pages\/[^"]+\.js)"/.exec(
        alphaHtml,
      )
      const betaScriptMatch = /src="(\/__vue-static\/assets\/js\/pages\/[^"]+\.js)"/.exec(betaHtml)
      expect(alphaScriptMatch?.[1]).toBeTruthy()
      expect(betaScriptMatch?.[1]).toBeTruthy()

      const alphaMod = await server.transformRequest(alphaScriptMatch![1]!)
      const betaMod = await server.transformRequest(betaScriptMatch![1]!)
      expect(alphaMod?.code).toContain('demo-wrapper.js')
      expect(betaMod?.code).toContain('demo-wrapper-2.js')

      // Verify dev server HTTP response resolves relative @import in virtual CSS
      const cssHrefMatch =
        /href="(\/__vue-static\/assets\/css\/components\/[^"]*layout\.css)"/.exec(alphaHtml)
      expect(cssHrefMatch?.[1]).toBeTruthy()
      const cssRes = await fetch(`${origin}${cssHrefMatch![1]!}`)
      expect(cssRes.status).toBe(200)
      const cssBody = await cssRes.text()
      expect(cssBody).toContain('--ui-blue: #2a80eb')
      expect(cssBody).toContain('html.dark')
    } finally {
      await server.close()
    }
  }, 30000)
})
