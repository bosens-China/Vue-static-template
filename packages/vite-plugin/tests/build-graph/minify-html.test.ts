import fs from 'node:fs'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

function createMinifyFixture(): Record<string, string> {
  return {
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Minify Test</title>
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>
`,
    'src/pages/index.vue': `<script setup lang="ts">
const codeHtml = '<pre class="shiki"><code>  const a = 1;\\n    const b = 2;</code></pre>'
const inlineCodeHtml = '<p>Keep <code>v-if  exact</code> spaces.</p>'
const licenseComment = '<!--! Copyright 2026 -->'
const devComment = '<!-- stripped comment -->'
</script>
<template>
  <main class="page">
    <div v-html="licenseComment"></div>
    <div v-html="devComment"></div>
    <h1>HTML Minification</h1>
    <p>
      Use <code>v-if</code> right now.
    </p>
    <div v-html="inlineCodeHtml"></div>
    <div class="inline-row">
      <span>Alpha</span> <span>Beta</span>
      <button type="button">OK</button> <button type="button">Cancel</button>
    </div>
    <div v-html="codeHtml"></div>
    <textarea rows="3">  line 1
    line 2</textarea>
  </main>
</template>
`,
    'src/pages/about.vue': `<template>
  <main>
    <h1>About</h1>
    <p>Second page enables multi-page speculation rules.</p>
  </main>
</template>
`,
  }
}

describe('minifyHtml option in vite-plugin-vue-static', () => {
  it('minifies build HTML safely (smaller output, intact pre/code/textarea/inline spacing, compact speculationrules)', async () => {
    const defaultRoot = createTempProject(createMinifyFixture())
    await build({
      root: defaultRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })
    const defaultHtml = fs.readFileSync(path.join(defaultRoot, 'dist/index.html'), 'utf-8')
    expect(defaultHtml).toContain('<script type="speculationrules">\n')

    const minifiedRoot = createTempProject(createMinifyFixture())
    await build({
      root: minifiedRoot,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ minifyHtml: true })],
    })
    const minHtml = fs.readFileSync(path.join(minifiedRoot, 'dist/index.html'), 'utf-8')

    // Strictly smaller than formatted output
    expect(Buffer.byteLength(minHtml, 'utf-8')).toBeLessThan(
      Buffer.byteLength(defaultHtml, 'utf-8'),
    )

    // Pre/code block preserved verbatim
    expect(minHtml).toContain(
      '<pre class="shiki"><code>  const a = 1;\n    const b = 2;</code></pre>',
    )

    // Inline code keeps internal double space and surrounding word spaces
    expect(minHtml).toContain('<p>Use <code>v-if</code> right now.</p>')
    expect(minHtml).toContain('<p>Keep <code>v-if  exact</code> spaces.</p>')

    // Inline phrasing spacing preserved
    expect(minHtml).toContain('<span>Alpha</span> <span>Beta</span>')
    expect(minHtml).toContain(
      '<button type="button">OK</button> <button type="button">Cancel</button>',
    )

    // Textarea whitespace preserved verbatim
    expect(minHtml).toContain('<textarea rows="3">  line 1\n    line 2</textarea>')

    // Comments: regular comment stripped, bang-comment preserved
    expect(minHtml).not.toContain('stripped comment')
    expect(minHtml).toContain('<!--! Copyright 2026 -->')

    // Speculation rules script uses compact single-line JSON
    const specMatch = /<script type="speculationrules">([\s\S]*?)<\/script>/.exec(minHtml)
    expect(specMatch).not.toBeNull()
    expect(specMatch![1]).not.toContain('\n')
    expect(() => JSON.parse(specMatch![1]!)).not.toThrow()
  }, 30_000)

  it('keeps dev server HTML unminified even when minifyHtml: true is set', async () => {
    const root = createTempProject(createMinifyFixture())
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true },
      plugins: [vueStatic({ minifyHtml: true })],
    })
    try {
      const rawShell = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      const transformed = await server.transformIndexHtml('/', rawShell)
      // Dev output remains multi-line readable HTML
      expect(transformed.split('\n').length).toBeGreaterThan(8)
      expect(transformed).toContain('<h1>HTML Minification</h1>')
    } finally {
      await server.close()
    }
  }, 30_000)
})
