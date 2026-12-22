import fs from 'node:fs'
import path from 'node:path'
import { formatCompileDiagnostic } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { markdown } from '../../../markdown/dist/index.js'
import { checkSite, vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

const testAliases = {
  'vite-plugin-vue-static': path.resolve(import.meta.dirname, '../../dist/index.js'),
  '@vue-static-template/markdown/content': path.resolve(
    import.meta.dirname,
    '../../../markdown/dist/content.js',
  ),
  '@vue-static-template/markdown': path.resolve(
    import.meta.dirname,
    '../../../markdown/dist/index.js',
  ),
}

afterEach(cleanup)

describe('markdown headings in usePage() and validateFrontmatter', () => {
  it('renders a table of contents from usePage().headings in layout.vue with 0 B JS and normalized frontmatter', async () => {
    const root = createTempProject({
      'src/pages/layout.vue': `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
const page = usePage<{ title: string; draft: boolean }>()
</script>
<template>
  <nav class="toc"><a v-for="h in page.headings" :key="h.id" :href="'#' + h.id" :data-depth="h.depth">{{ h.text }}</a></nav>
  <span class="draft">{{ page.frontmatter.draft }}</span>
  <main><slot /></main>
</template>
`,
      'src/pages/post.md': `---\ntitle: Post\n---\n\n## First\n\ntext\n\n### Second part\n`,
    })

    await runBuild({
      root,
      resolve: { alias: testAliases },
      plugins: [
        vueStatic({
          extensions: [markdown({ validateFrontmatter: (data) => ({ draft: false, ...data }) })],
          navigation: false,
        }),
      ],
    })

    const distDir = path.join(root, 'dist')
    expect(listFilesRecursive(distDir).filter((f) => f.endsWith('.js'))).toEqual([])
    const html = read(distDir, 'post.html')
    expect(html).toContain('href="#first"')
    expect(html).toContain('data-depth="3"')
    expect(html).toContain('Second part')
    expect(html).toContain('class="draft">false<')
  })

  it('fails build and check --full with INVALID_FRONTMATTER when async validation rejects', async () => {
    const root = createTempProject({
      'src/pages/post.md': `---\nauthor: x\n---\n\nBody\n`,
    })
    const extension = markdown({
      validateFrontmatter: async (data) => {
        if (typeof data.title !== 'string') throw new Error('title is required')
        return data
      },
    })

    await expect(
      runBuild({
        root,
        resolve: { alias: testAliases },
        plugins: [vueStatic({ extensions: [extension], navigation: false })],
      }),
    ).rejects.toThrow(/INVALID_FRONTMATTER[\s\S]*title is required/)

    const res = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: { extensions: [extension] },
    })
    expect(res.ok).toBe(false)
    const diag = res.diagnostics.find((d) => d.code === 'INVALID_FRONTMATTER')
    expect(diag).toBeDefined()
    expect(diag?.message).toContain('route "/post"')
    expect(diag?.message).not.toContain('[INVALID_FRONTMATTER]')
    expect(diag?.file).toContain('post.md')
    expect(diag?.hint).toContain('validateFrontmatter')
    expect(diag?.hint).not.toContain('valid YAML mapping')

    const formatted = formatCompileDiagnostic(diag!)
    expect(formatted.match(/\[INVALID_FRONTMATTER\]/g)).toHaveLength(1)
    expect(formatted.match(/^Hint:/gm)).toHaveLength(1)
    expect(formatted.match(/^Docs:/gm)).toHaveLength(1)
  })

  it('reports sync validateFrontmatter and YAML errors once with the right hint in check --full', async () => {
    const syncRoot = createTempProject({
      'src/pages/bad.md': `---\ntags: not-an-array\n---\n\nBody\n`,
    })
    const syncExt = markdown({
      validateFrontmatter: (data, ctx) => {
        if (!Array.isArray(data.tags)) {
          throw new Error(`Expected "tags" to be an array in ${ctx.route}`)
        }
        return data
      },
    })
    const syncRes = await checkSite({
      root: syncRoot,
      configFile: false,
      full: true,
      pluginOptions: { extensions: [syncExt] },
    })
    expect(syncRes.ok).toBe(false)
    const syncDiags = syncRes.diagnostics.filter((d) => d.code === 'INVALID_FRONTMATTER')
    expect(syncDiags).toHaveLength(1)
    const syncDiag = syncDiags[0]!
    expect(syncDiag.message).toContain('Expected "tags" to be an array in /bad')
    expect(syncDiag.message).not.toContain('[INVALID_FRONTMATTER]')
    expect(syncDiag.hint).toContain('validateFrontmatter')
    expect(syncDiag.hint).not.toContain('valid YAML mapping')
    const syncFormatted = formatCompileDiagnostic(syncDiag)
    expect(syncFormatted.match(/\[INVALID_FRONTMATTER\]/g)).toHaveLength(1)
    expect(syncFormatted.match(/^Hint:/gm)).toHaveLength(1)
    expect(syncFormatted.match(/^Docs:/gm)).toHaveLength(1)

    const yamlRoot = createTempProject({
      'src/pages/broken.md': `---\ntitle: [unterminated\n---\n\nBody\n`,
    })
    const yamlRes = await checkSite({
      root: yamlRoot,
      configFile: false,
      full: true,
      pluginOptions: { extensions: [markdown()] },
    })
    expect(yamlRes.ok).toBe(false)
    const yamlDiag = yamlRes.diagnostics.find((d) => d.code === 'INVALID_FRONTMATTER')!
    expect(yamlDiag.hint).toContain('valid YAML mapping')
    const yamlFormatted = formatCompileDiagnostic(yamlDiag)
    expect(yamlFormatted.match(/\[INVALID_FRONTMATTER\]/g)).toHaveLength(1)
    expect(yamlFormatted.match(/^Hint:/gm)).toHaveLength(1)
    expect(yamlFormatted.match(/^Docs:/gm)).toHaveLength(1)
  })
})
