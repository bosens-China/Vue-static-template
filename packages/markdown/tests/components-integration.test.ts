import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { afterEach, describe, expect, it } from 'vitest'
import { markdown } from '../src/index.js'

const tempDirs: string[] = []

function makeProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-e2e-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

describe('markdown components & containers Vite e2e', () => {
  it('compiles static mapped components to 0 B JS, interactive components to one shared chunk, and protects v-pre prose', async () => {
    const root = makeProject({
      'index.html': `<!doctype html>
<html lang="zh-CN">
  <head><meta charset="utf-8" /><title>Test</title></head>
  <body><!--app-html--></body>
</html>
`,
      'src/components/TipBox.vue': `<script setup lang="ts">
defineProps<{
  title?: string
  name?: string
  params?: string
  attrs?: Record<string, string | boolean>
}>()
</script>
<template>
  <aside class="tip-box">
    <strong v-if="title" class="tip-title">{{ title }}</strong>
    <div class="tip-body"><slot /></div>
  </aside>
</template>
`,
      'src/components/CodeCard.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { code, lang, title } = defineProps<{ code: string; lang: string; title?: string }>()
const copied = ref(false)
function copy() {
  copied.value = true
}
</script>
<template>
  <div class="code-card" :data-lang="lang">
    <span v-if="title" class="code-title">{{ title }}</span>
    <button type="button" @click="copy">{{ copied ? '已复制' : '复制' }}</button>
    <pre><code>{{ code }}</code></pre>
  </div>
</template>
`,
      'src/pages/static-only.md': `---
title: Static Only
---

# Static Page

Prose with {{ count }} and <span v-if="false" data-x="1">raw</span> and \`<span @click="noop">code</span>\`.

:::tip 注意事项
这是静态提示内容，包含 {{ rawExpr }}。
:::
`,
      'src/pages/interactive-a.md': `---
title: Interactive A
---

# Page A

Prose with {{ count }}.

:::tip 提示 A
\`\`\`ts title="a.ts"
const a = 1
\`\`\`
:::
`,
      'src/pages/interactive-b.md': `---
title: Interactive B
---

# Page B

\`\`\`ts title="b.ts"
const b = 2
\`\`\`
`,
    })

    const outDir = path.join(root, 'dist')
    await build({
      root,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [
        vueStatic({
          extensions: [
            markdown({
              components: { code: '@/components/CodeCard.vue' },
              containers: { tip: '@/components/TipBox.vue' },
            }),
          ],
        }),
      ],
    })

    const staticHtml = fs.readFileSync(path.join(outDir, 'static-only.html'), 'utf-8')
    expect(staticHtml).toContain('注意事项')
    expect(staticHtml).toContain('这是静态提示内容')
    expect(staticHtml).toContain('{{ count }}')
    expect(staticHtml).toContain('{{ rawExpr }}')
    expect(staticHtml).not.toContain(' v-pre')
    expect(staticHtml).not.toMatch(/<script\b[^>]*type="module"/i)

    const htmlA = fs.readFileSync(path.join(outDir, 'interactive-a.html'), 'utf-8')
    const htmlB = fs.readFileSync(path.join(outDir, 'interactive-b.html'), 'utf-8')
    expect(htmlA).toContain('tip-box')
    expect(htmlA).toContain('提示 A')
    expect(htmlA).toContain('a.ts')
    expect(htmlA).toContain('{{ count }}')
    expect(htmlA).not.toContain(' v-pre')
    expect(htmlB).toContain('b.ts')

    // Both interactive pages should share a single component chunk for CodeCard.vue
    const compJsDir = path.join(outDir, 'assets/js/components')
    const compFiles = fs.existsSync(compJsDir)
      ? fs.readdirSync(compJsDir).filter((f) => f.endsWith('.js'))
      : []
    expect(compFiles.length).toBe(1)
  })

  it('compiles raw HTML wrapping mapped links without executing v-html or crashing on </template>', async () => {
    const root = makeProject({
      'index.html': `<!doctype html>
<html lang="zh-CN">
  <head><meta charset="utf-8" /><title>Security</title></head>
  <body><!--app-html--></body>
</html>
`,
      'src/components/SmartLink.vue': `<script setup lang="ts">
const { href } = defineProps<{ href: string }>()
</script>
<template><a class="smart-link" :href="href"><slot /></a></template>
`,
      'src/pages/safe.md': `# [Safe Guide](./start.md)

<div v-html="'<img src=x onerror=alert(1)>'">

See [docs](./docs.md)

</div>

</template>
`,
    })

    const outDir = path.join(root, 'dist')
    await build({
      root,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      resolve: { alias: { '@': path.join(root, 'src') } },
      plugins: [
        vueStatic({ extensions: [markdown({ components: { a: '@/components/SmartLink.vue' } })] }),
      ],
    })

    const html = fs.readFileSync(path.join(outDir, 'safe.html'), 'utf-8')
    expect(html).toContain('smart-link')
    expect(html).toContain('id="safe-guide"')
    expect(html).not.toContain('onerror=alert(1)')
    expect(html).not.toContain('v-html=')
    expect(html).toContain('&lt;/template&gt;')
  })
})
