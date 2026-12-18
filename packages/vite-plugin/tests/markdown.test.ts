import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { formatCode } from '@vue-static-template/core'
import { build } from 'vite'
import {
  computed,
  definePageMeta,
  highlightCode,
  ref,
  renderMarkdown,
  useId,
  useTemplateRef,
  vueStatic,
} from '../src/index.js'

const tempDirs: string[] = []
const pluginDistEntry = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../dist/index.js',
)

function createTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vue-static-md-test-'))
  tempDirs.push(dir)

  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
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

describe('highlightCode and renderMarkdown', () => {
  it('highlights code with dual-theme CSS variables and preserves indentation after formatting', async () => {
    const snippet = `function greet(name: string) {\n  return \`Hello, \${name}\`\n}`
    const highlighted = await highlightCode(snippet, 'ts')

    expect(highlighted).toContain('class="shiki')
    expect(highlighted).toContain('--shiki-light:')
    expect(highlighted).toContain('--shiki-dark:')

    const formatted = await formatCode(`<div>${highlighted}</div>`, 'html')
    expect(formatted).toContain('  return')
  })

  it('loads custom Shiki lightTheme and darkTheme on demand', async () => {
    const highlighted = await highlightCode('const x = 1', {
      lang: 'ts',
      lightTheme: 'vitesse-light',
      darkTheme: 'vitesse-dark',
    })
    expect(highlighted).toContain('vitesse-light')
    expect(highlighted).toContain('vitesse-dark')
    expect(highlighted).toContain('--shiki-light:')
    expect(highlighted).toContain('--shiki-dark:')
  })

  it('falls back safely to plain text for unknown languages', async () => {
    const highlighted = await highlightCode('raw <tag> content', 'nonexistent-lang-xyz')
    expect(highlighted).toContain('class="shiki')
    expect(highlighted).not.toContain('<tag>')
    expect(highlighted).toMatch(/(?:&lt;|&#x3C;)tag/)
  })

  it('renders Markdown with YAML frontmatter, heading TOC anchors, and Shiki blocks in batch zero-JS pages', async () => {
    const mdSource = `---
title: Remote Markdown Guide
description: Built at compile time with zero browser JS
---

# Remote Markdown Guide

## Getting Started

Install dependencies and configure Vite.

\`\`\`ts
export const ready = true
\`\`\`

### Nested Heading

Done.
`
    const rendered = await renderMarkdown(mdSource)
    expect(rendered.frontmatter).toEqual({
      title: 'Remote Markdown Guide',
      description: 'Built at compile time with zero browser JS',
    })
    expect(rendered.toc).toEqual([
      { id: 'getting-started', text: 'Getting Started', depth: 2 },
      { id: 'nested-heading', text: 'Nested Heading', depth: 3 },
    ])
    expect(rendered.html).toContain('<h2 id="getting-started">Getting Started</h2>')
    expect(rendered.html).toContain('<h3 id="nested-heading">Nested Heading</h3>')
    expect(rendered.html).toContain('class="shiki')
    expect(rendered.html).toContain('--shiki-light:')

    const root = createTempProject({
      'index.html': `<!doctype html><html lang="zh-CN"><head><title>MD</title></head><body></body></html>`,
      'src/content/guide.md': mdSource,
      'src/pages/blog/[slug].paths.ts': `import fs from 'node:fs'
import path from 'node:path'
import { renderMarkdown } from ${JSON.stringify(pluginDistEntry)}

export default async function () {
  const md = fs.readFileSync(path.resolve(import.meta.dirname, '../../content/guide.md'), 'utf-8')
  const { html, frontmatter, toc } = await renderMarkdown(md)
  return [
    {
      params: { slug: 'remote-guide' },
      props: { html, toc },
      meta: { title: frontmatter.title, description: frontmatter.description },
    },
  ]
}
`,
      'src/pages/blog/[slug].vue': `<script setup lang="ts">
const { html, toc = [] } = defineProps<{
  html: string
  toc?: { id: string; text: string; depth: number }[]
}>()
</script>
<template>
  <article>
    <nav>
      <a v-for="item in toc" :href="'#' + item.id">{{ item.text }}</a>
    </nav>
    <div v-html="html"></div>
  </article>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const outHtml = fs.readFileSync(path.join(distDir, 'blog/remote-guide.html'), 'utf-8')
    expect(outHtml).toContain('<title>Remote Markdown Guide</title>')
    expect(outHtml).toContain('href="#getting-started"')
    expect(outHtml).toContain('<h2 id="getting-started">Getting Started</h2>')
    expect(outHtml).toContain('class="shiki')
    expect(outHtml).not.toContain('<script')
    expect(fs.existsSync(path.join(distDir, 'blog/remote-guide.js'))).toBe(false)
    expect(fs.existsSync(path.join(distDir, 'vendor'))).toBe(false)
  })

  it('builds explicit vite-plugin-vue-static macro imports with zero vendor chunk and guards runtime stub calls', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>Macro Test</title></head>
  <body><div id="app"></div></body>
</html>`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref, computed, useTemplateRef, useId, definePageMeta } from 'vite-plugin-vue-static'

definePageMeta({ title: 'Explicit Vite Imports' })
const fieldId = useId()
const count = ref(1)
const doubled = computed(() => count.value * 2)
const btn = useTemplateRef<HTMLButtonElement>('btn')

function inc() {
  count.value++
  if (btn.value) btn.value.dataset.total = String(doubled.value)
}
</script>
<template>
  <button ref="btn" :id="fieldId" type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const distDir = path.join(root, 'dist')
    const outHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    const outJs = fs.readFileSync(path.join(distDir, 'assets/js/pages/index.js'), 'utf-8')

    expect(outHtml).toContain('<title>Explicit Vite Imports</title>')
    expect(outHtml).toContain('id="v-id-1"')
    expect(outJs).not.toContain('vite-plugin-vue-static')
    expect(fs.existsSync(path.join(distDir, 'assets/js/vendor'))).toBe(false)

    expect(() => ref(0)).toThrow(/compile-time primitive\/macro/)
    expect(() => computed(() => 1)).toThrow(/compile-time primitive\/macro/)
    expect(() => useTemplateRef('btn')).toThrow(/compile-time primitive\/macro/)
    expect(() => useId()).toThrow(/compile-time primitive\/macro/)
    expect(() => definePageMeta({ title: 'x' })).toThrow(/compile-time primitive\/macro/)
  })
})
