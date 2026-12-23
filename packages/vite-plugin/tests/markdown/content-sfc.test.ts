import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { checkSite, vueStatic, type ContentExtension } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

const testAliases = {
  'vite-plugin-vue-static': path.resolve(import.meta.dirname, '../../dist/index.js'),
}

function createVirtualSfcExtension(usedExtra?: string): ContentExtension {
  return {
    name: 'test-virtual-sfc',
    extensions: ['.mdx'],
    inspectPage({ source }) {
      const m = /^title:\s*(.+)$/m.exec(source)
      return { meta: m ? { title: m[1]!.trim() } : undefined }
    },
    transformPage({ source, filePath }) {
      const body = source.replace(/^title:.*\r?\n?/, '')
      const imports: string[] = []
      if (body.includes('<StaticBadge')) {
        imports.push("import StaticBadge from '@/components/StaticBadge.vue'")
      }
      if (body.includes('<Counter')) {
        imports.push("import Counter from '@/components/Counter.vue'")
      }
      const script = imports.length
        ? `<script setup lang="ts">\n${imports.join('\n')}\n</script>\n`
        : ''
      return {
        html: body,
        sfc: `${script}<template>\n${body}\n</template>`,
        usedFiles: usedExtra ? [path.resolve(path.dirname(filePath), usedExtra)] : undefined,
      }
    },
  }
}

afterEach(cleanup)

describe('ContentExtension virtual SFC output', () => {
  it('compiles static components in virtual SFC with 0 B JS and passes strictStatic', async () => {
    const root = createTempProject({
      'src/pages/layout.vue': `<template><main class="shell"><slot /></main></template>`,
      'src/components/StaticBadge.vue': `<script setup lang="ts">
defineProps<{ label: string }>()
</script>
<template><span class="badge">{{ label }}</span></template>
<style scoped>.badge { font-weight: 600; }</style>`,
      'src/pages/index.mdx': `title: Static SFC
<StaticBadge label="Zero JS" />
<div v-pre><code>{{ literal }}</code></div>`,
    })

    await runBuild({
      root,
      resolve: { alias: testAliases },
      plugins: [
        vueStatic({
          extensions: [createVirtualSfcExtension()],
          navigation: false,
          strictStatic: true,
        }),
      ],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([])
    const html = read(distDir, 'index.html')
    expect(html).toContain('<main class="shell">')
    expect(html).toContain('Zero JS')
    expect(html).toContain('<code>{{ literal }}</code>')
    expect(html).not.toContain('v-pre')
  })

  it('emits interactive component chunks, scoped CSS, and tracks usedFiles in check/inspect', async () => {
    const root = createTempProject({
      'src/pages/layout.vue': `<template><div class="wrap"><slot /></div></template>`,
      'src/components/Counter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
const inc = () => {
  n.value++
}
</script>
<template><button class="counter" @click="inc">{{ n }}</button></template>
<style scoped>.counter { padding: 4px 8px; }</style>`,
      'src/pages/extra.txt': 'extra dependency',
      'src/pages/index.mdx': `title: Interactive SFC
<Counter />`,
    })

    const ext = createVirtualSfcExtension('extra.txt')
    await runBuild({
      root,
      resolve: { alias: testAliases },
      plugins: [vueStatic({ extensions: [ext], navigation: false })],
    })

    const distDir = path.join(root, 'dist')
    const files = listFilesRecursive(distDir)
    expect(files.some((f) => f.endsWith('.js'))).toBe(true)
    expect(files.some((f) => f.endsWith('.css'))).toBe(true)
    const html = read(distDir, 'index.html')
    expect(html).toContain('<div class="wrap">')
    expect(html).toContain('class="counter"')
    expect(html).toContain('data-v-counter')

    const checked = await checkSite({
      root,
      full: true,
      configFile: false,
      pluginOptions: { extensions: [ext], navigation: false },
    })
    expect(checked.ok).toBe(true)
    expect(checked.diagnostics).toEqual([])
  })
})
