import { describe, expect, it } from 'vitest'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  type VueStaticCompileError,
  browserRuntime,
  compilePageBrowser,
  compileSfcBrowser,
  findCompileOnlyMacroImports,
  scanModuleMetadata,
  type StaticDataResolver,
} from '../../src/browser.js'

function createPureBrowserResolver(
  files: Record<string, string>,
  asyncData: Record<string, Record<string, unknown>> = {},
): StaticDataResolver {
  const normalize = (p: string): string => {
    const parts: string[] = []
    for (const seg of p.split('/')) {
      if (!seg || seg === '.') continue
      if (seg === '..') parts.pop()
      else parts.push(seg)
    }
    return `/${parts.join('/')}`
  }

  const dirname = (p: string): string => {
    const idx = p.lastIndexOf('/')
    return idx <= 0 ? '/' : p.slice(0, idx)
  }

  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('.')) return null
      const base = normalize(`${dirname(importer)}/${specifier}`)
      for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}.vue`, `${base}.json`]) {
        if (candidate in files || candidate in asyncData) return candidate
      }
      return null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      await Promise.resolve()
      if (filePath in asyncData) return asyncData[filePath]!
      throw new Error(`Missing data module: ${filePath}`)
    },
  }
}

describe('isolated @vue-static-template/core/browser entrypoint (zero src/index.js import)', () => {
  it('compiles template expressions, TS syntax, and destructured v-for via compileSfcBrowser', async () => {
    const sfc = `
<script setup lang="ts">
import type { Ref } from 'vue'
import { computed, definePageMeta, ref } from '@vue-static-template/core/browser'

interface TaskItem {
  id: string
  title: string
  points: number
}
type FilterKind = 'all' | 'top'

const { heading = 'Sprint' } = defineProps<{ heading?: string }>()
definePageMeta({
  title: \`\${heading} Board\`,
  description: 'Isolated browser compile',
})

const staticRows: TaskItem[] = [
  { id: 't1', title: 'Alpha', points: 3 },
  { id: 't2', title: 'Beta', points: 5 },
]
const dynamicRows = ref<TaskItem[]>([{ id: 'd1', title: 'Live', points: 8 }])
const bonus = ref<number>(2)
const mode = 'all' as FilterKind
const totalBonus = computed<number>(() => (bonus.value satisfies number) * 10)

function addBonus(step = 1): void {
  const _unusedTypeCheck: Ref<number> | null = null
  void _unusedTypeCheck
  if (mode === 'all') {
    bonus.value += step
  }
}
</script>
<template>
  <section class="board">
    <h1>{{ heading.toUpperCase() }} ({{ totalBonus }})</h1>
    <ul class="static-list">
      <li v-for="({ id, title, points }, idx) in staticRows" :data-id="id">
        #{{ idx + 1 }} {{ title }}: {{ points * 2 }}
      </li>
    </ul>
    <ul class="live-list">
      <li v-for="({ id, title }, idx) in dynamicRows">{{ idx }}:{{ id }}-{{ title }}</li>
    </ul>
    <button type="button" @click="addBonus(3)">+{{ bonus }}</button>
  </section>
</template>
`
    const res = await compileSfcBrowser(sfc, 'Board.vue', {
      props: { heading: 'Core' },
    })

    expect(res.hasInteraction).toBe(true)
    expect(res.html).toContain('CORE (')
    expect(res.html).toContain('>20</span>')
    expect(res.html).toContain('data-id="t1"')
    expect(res.html).toContain('#1 Alpha: 6')
    expect(res.html).toContain('#2 Beta: 10')
    expect(res.html).toContain('0:d1-Live')

    expect(res.js).not.toContain('interface TaskItem')
    expect(res.js).not.toContain('type FilterKind')
    expect(res.js).not.toContain('satisfies')
    expect(res.js).not.toContain('as FilterKind')
    expect(
      () =>
        new Function(
          res.js
            .replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
            .replace(/^export /gm, ''),
        ),
    ).not.toThrow()
  })

  it('resolves definePageMeta, async static data, and child components via compilePageBrowser', async () => {
    const resolver = createPureBrowserResolver(
      {
        '/src/layouts/default.vue': `
<script setup lang="ts">
const { pageTitle = '' } = defineProps<{ pageTitle?: string }>()
</script>
<template><div class="shell" :data-title="pageTitle"><slot /></div></template>
`,
        '/src/components/TagPill.vue': `
<script setup lang="ts">
const { code, label } = defineProps<{ code: string; label: string }>()
</script>
<template><span class="pill" :data-code="code">{{ label }}</span></template>
<style scoped>.pill { padding: 2px 6px; }</style>
`,
        '/src/pages/guide.vue': `
<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
import { SITE_NAME, TAGS } from '../data/guide'
import TagPill from '../components/TagPill.vue'

definePageMeta({
  title: \`Guide - \${SITE_NAME}\`,
  description: 'Zero Node runtime leak',
  lang: 'en',
  meta: { 'og:type': 'article' },
})
</script>
<template>
  <article>
    <TagPill v-for="({ code, label }, i) in TAGS" :code="code" :label="\`\${i + 1}.\${label}\`" />
  </article>
</template>
`,
      },
      {
        '/src/data/guide.ts': {
          SITE_NAME: 'Vue Static',
          TAGS: [
            { code: 'ssg', label: 'Static' },
            { code: 'ts', label: 'Typed' },
          ],
        },
      },
    )

    const page = await compilePageBrowser({
      entryFile: '/src/pages/guide.vue',
      layouts: ['/src/layouts/default.vue'],
      resolver,
    })

    expect(page.meta).toEqual({
      title: 'Guide - Vue Static',
      description: 'Zero Node runtime leak',
      lang: 'en',
      meta: { 'og:type': 'article' },
    })
    expect(page.html).toContain('data-title="Guide - Vue Static"')
    expect(page.html).toContain('data-code="ssg"')
    expect(page.html).toContain('1.Static')
    expect(page.html).toContain('2.Typed')
    expect(page.styles.map((s) => s.fileName)).toEqual(['assets/css/components/tag-pill.css'])

    for (const badGlobal of ['Buffer.from("x").toString()', 'self.name', 'process.env.TITLE']) {
      await expect(
        compilePageBrowser({
          entryFile: '/src/pages/bad.vue',
          resolver: createPureBrowserResolver({
            '/src/pages/bad.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ title: ${badGlobal} })
</script><template><p>bad</p></template>`,
          }),
        }),
      ).rejects.toMatchObject({
        name: 'VueStaticCompileError',
        diagnostic: { code: 'INVALID_PAGE_META' },
      } satisfies { name: string; diagnostic: Partial<VueStaticCompileError['diagnostic']> })
    }
  })

  it('exposes pure macro-import guard helpers on browser entrypoint', () => {
    expect(FRAMEWORK_MACRO_SOURCES.has('@vue-static-template/core/browser')).toBe(true)
    expect(COMPILE_TIME_ONLY_SYMBOLS.has('useId')).toBe(true)
    const meta = scanModuleMetadata(
      `import { ref, useId, type useTemplateRef } from '@vue-static-template/core/browser'`,
      browserRuntime,
    )
    expect(findCompileOnlyMacroImports(meta.imports)).toEqual(['useId'])
  })
})
