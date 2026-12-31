import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import UnoCSS from 'unocss/vite'
import { presetWind3 } from 'unocss'
import { stripCodeBodiesForHtml } from '../../src/assets/unocss.js'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempDir, createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')

afterEach(cleanup)

describe('UnoCSS extraction isolation from code-block example strings (L2)', () => {
  it('strips nested <pre> and inline <code> bodies while preserving classes on <pre> and <code> tags', () => {
    const html = [
      '<section class="p-6">',
      '<pre class="bg-slate-900 rounded-lg"><code class="font-mono">',
      '&lt;div class="bg-fuchsia-950"&gt;example&lt;/div&gt;',
      '<pre class="bg-orange-800">nested</pre> trailing bg-cyan-800',
      '</code></pre>',
      '<p>Use <code class="px-1.5 py-0.5">class="bg-rose-900 text-lime-300"</code> inline.</p>',
      '<div class="mt-4">after</div>',
      '</section>',
    ].join('')

    const stripped = stripCodeBodiesForHtml(html)
    expect(stripped).toContain('<pre class="bg-slate-900 rounded-lg">')
    expect(stripped).toContain('<code class="font-mono">')
    expect(stripped).toContain('<code class="px-1.5 py-0.5">')
    expect(stripped).toContain('<div class="mt-4">after</div>')
    expect(stripped).not.toContain('bg-fuchsia-950')
    expect(stripped).not.toContain('bg-orange-800')
    expect(stripped).not.toContain('bg-cyan-800')
    expect(stripped).not.toContain('bg-rose-900')
    expect(stripped).not.toContain('text-lime-300')

    const malformed =
      '<div class="flex">hi</div></code><p class="p-4"><code class="text-sm">bg-pink-800</p><footer class="mt-8">ok</footer>'
    const strippedMalformed = stripCodeBodiesForHtml(malformed)
    expect(strippedMalformed).toContain('class="flex"')
    expect(strippedMalformed).toContain('class="mt-8"')
    expect(strippedMalformed).not.toContain('bg-pink-800')
  })

  it('does not leak utility classes from SFC code props or compile-time TS snippets into uno.css, while keeping static & dynamic classes', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html><html><head><title>Uno Isolation</title></head><body></body></html>`,
      'src/data/snippets.ts': `export const DOC_SNIPPET = '<div class="bg-rose-900 text-amber-200">from ts data</div>'\n`,
      'src/components/CodeBox.vue': `<script setup lang="ts">
const { code } = defineProps<{ code: string }>()
</script>
<template>
  <pre class="bg-slate-900 p-4"><code class="font-mono">{{ code }}</code></pre>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import CodeBox from '../components/CodeBox.vue'
import { DOC_SNIPPET } from '../data/snippets'

const active = ref(false)
function toggle() {
  active.value = !active.value
}
</script>
<template>
  <main class="max-w-3xl mx-auto">
    <CodeBox code="<div class='bg-fuchsia-700 text-lime-400'>inline prop snippet</div>" />
    <CodeBox :code="DOC_SNIPPET" />
    <p>Inline <code class="px-1">bg-indigo-800</code> token.</p>
    <button type="button" :class="active ? 'bg-emerald-600' : 'bg-zinc-200'" @click="toggle">
      Toggle
    </button>
  </main>
</template>
`,
    })

    const outDir = createTempDir('vst-uno-code-iso-')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true, cssMinify: false },
      plugins: [UnoCSS({ presets: [presetWind3()] }), vueStatic({ navigation: false })],
    })

    const pageCssFile = listFilesRecursive(outDir).find((f) =>
      /^assets\/css\/pages\/index-[a-f0-9]{8}\.css$/.test(f),
    )!
    expect(pageCssFile).toBeDefined()
    const pageCss = read(outDir, pageCssFile)
    expect(pageCss).toContain('.max-w-3xl')
    expect(pageCss).toContain('.bg-slate-900')
    expect(pageCss).toContain('.font-mono')
    expect(pageCss).toContain('.px-1')
    expect(pageCss).toContain('.bg-emerald-600')
    expect(pageCss).toContain('.bg-zinc-200')

    expect(pageCss).not.toContain('.bg-fuchsia-700')
    expect(pageCss).not.toContain('.text-lime-400')
    expect(pageCss).not.toContain('.bg-rose-900')
    expect(pageCss).not.toContain('.text-amber-200')
    expect(pageCss).not.toContain('.bg-indigo-800')
  })
})
