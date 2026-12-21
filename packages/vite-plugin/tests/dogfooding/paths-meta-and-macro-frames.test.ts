import fs from 'node:fs'
import path from 'node:path'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { build } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { loadPathsEntries } from '../../src/assets/paths-loader.js'
import { assertNoExternalCompileOnlyMacroImports } from '../../src/diagnostics/macro-guard.js'
import { checkSite, vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

describe('.paths meta.canonical and meta.links', () => {
  it('preserves per-route canonical and links in emitted HTML', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head><title>P</title></head><body></body></html>',
      'src/pages/post/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><h1>{{ title }}</h1></template>
`,
      'src/pages/post/[slug].paths.ts': `export default [
  {
    params: { slug: 'hello' },
    props: { title: 'Hello' },
    meta: {
      title: 'Hello',
      canonical: 'https://example.com/original/hello/',
      links: [{ rel: 'alternate', hreflang: 'zh', href: 'https://example.com/zh/hello/' }],
    },
  },
]
`,
    })
    const outDir = path.join(root, 'dist')
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
      plugins: [vueStatic()],
    })
    const html = fs.readFileSync(path.join(outDir, 'post/hello.html'), 'utf-8')
    expect(html).toContain('rel="canonical"')
    expect(html).toContain('https://example.com/original/hello/')
    expect(html).toContain('hreflang="zh"')
    expect(html).toContain('https://example.com/zh/hello/')
  }, 30000)

  it('rejects invalid canonical and links shapes with an entry-indexed message', async () => {
    const root = createTempProject({
      'bad-canonical.paths.json': JSON.stringify([{ params: { a: 'x' }, meta: { canonical: 1 } }]),
      'bad-links.paths.json': JSON.stringify([
        { params: { a: 'x' }, meta: { links: [{ rel: 1 }] } },
      ]),
      'empty-link.paths.json': JSON.stringify([{ params: { a: 'x' }, meta: { links: [{}] } }]),
    })
    await expect(loadPathsEntries(path.join(root, 'bad-canonical.paths.json'))).rejects.toThrow(
      /Entry #1.*meta\.canonical/,
    )
    await expect(loadPathsEntries(path.join(root, 'bad-links.paths.json'))).rejects.toThrow(
      /Entry #1.*meta\.links/,
    )
    await expect(loadPathsEntries(path.join(root, 'empty-link.paths.json'))).rejects.toThrow(
      /meta\.links/,
    )
  })
})

describe('EXTERNAL_COMPILE_ONLY_MACRO line/column and frame', () => {
  it('checkSite pinpoints the offending import so frame is populated', async () => {
    const root = createTempProject({
      'src/pages/index.vue': '<template><p>hi</p></template>\n',
      'src/utils/bad.ts': `// header\nimport { ref, useId } from 'vite-plugin-vue-static'\nexport const id = useId()\nexport const n = ref(0)\n`,
    })
    const res = await checkSite({ root, configFile: false })
    const diag = res.diagnostics.find((d) => d.code === 'EXTERNAL_COMPILE_ONLY_MACRO')!
    expect(diag.line).toBe(2)
    expect(diag.column).toBe(28)
    expect(diag.frame).toContain("import { ref, useId } from 'vite-plugin-vue-static'")
    expect(diag.hint).toBeTruthy()
  })

  it('transform guard diagnostic carries line/column and frame', () => {
    const code = `import { useId } from 'vite-plugin-vue-static'\nexport const id = useId()\n`
    const seen: CompileDiagnostic[] = []
    expect(() =>
      assertNoExternalCompileOnlyMacroImports(code, '/proj/src/utils/bad.ts', '/proj', (d) =>
        seen.push(d),
      ),
    ).toThrow(/EXTERNAL_COMPILE_ONLY_MACRO/)
    expect(seen[0]).toMatchObject({ line: 1, column: 23 })
    expect(seen[0]!.frame).toContain('useId')
  })
})
