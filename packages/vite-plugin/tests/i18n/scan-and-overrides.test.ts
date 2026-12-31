import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import { scanPages } from '../../src/pages.js'
import {
  collectRouteTypePatterns,
  generateInferredRoutesDtsContent,
  generateRoutesDtsContent,
} from '../../src/routing/routes-dts.js'
import type { ContentExtension } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

function createMockMarkdownExtension(): ContentExtension {
  return {
    name: 'mock-md',
    extensions: ['.md'],
    inspectPage({ source }) {
      const noLayout = /^---\r?\n[\s\S]*?layout:\s*false[\s\S]*?\r?\n---/.test(source)
      return { layout: !noLayout }
    },
    transformPage({ source }) {
      const noLayout = /^---\r?\n[\s\S]*?layout:\s*false[\s\S]*?\r?\n---/.test(source)
      return { html: `<article>${source}</article>`, layout: !noLayout }
    },
  }
}

describe('i18n options validation, scanning, overrides, layout inheritance, and routes.d.ts', () => {
  it('fails fast on invalid i18n options at plugin init', () => {
    expect(() => vueStatic({ i18n: { defaultLocale: 'zh', locales: [] } })).toThrow(/non-empty/)
    expect(() => vueStatic({ i18n: { defaultLocale: 'zh', locales: ['zh', 'zh'] } })).toThrow(
      /Duplicate locale/,
    )
    expect(() => vueStatic({ i18n: { defaultLocale: 'zh', locales: ['zh', 'en/us'] } })).toThrow(
      /Invalid locale/,
    )
    expect(() => vueStatic({ i18n: { defaultLocale: 'zh', locales: ['zh', '(en)'] } })).toThrow(
      /Invalid locale/,
    )
    expect(() => vueStatic({ i18n: { defaultLocale: 'fr', locales: ['zh', 'en'] } })).toThrow(
      /defaultLocale/,
    )
  })

  it('fans out root .vue pages, prioritizes explicit <locale>/ over (group)/ fan-out, and detects same-priority conflicts', async () => {
    const root = createTempProject({
      'src/pages/index.vue': '<template><h1>Home</h1></template>\n',
      'src/pages/404.vue': '<template><h1>404</h1></template>\n',
      'src/pages/(marketing)/about.vue': '<template><h1>Root About</h1></template>\n',
      'src/pages/en/about.vue': '<template><h1>Explicit EN About</h1></template>\n',
      'src/pages/blog/en/note.vue': '<template><h1>Nested en dir is not locale</h1></template>\n',
    })

    const routes = await scanPages(root, 'src/pages', false, undefined, undefined, undefined, {
      i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
    })

    const byHtml = new Map(routes.map((r) => [r.htmlFileName, r]))
    expect([...byHtml.keys()].sort()).toEqual([
      '404.html',
      'about.html',
      'blog/en/note.html',
      'en/404.html',
      'en/about.html',
      'en/blog/en/note.html',
      'en/index.html',
      'index.html',
    ])

    expect(byHtml.get('about.html')?.entryFile).toContain('(marketing)')
    expect(byHtml.get('about.html')?.locale).toBe('zh')
    expect(byHtml.get('about.html')?.routePattern).toBe('/about')
    expect(byHtml.get('en/about.html')?.entryFile).toContain(path.join('en', 'about.vue'))
    expect(byHtml.get('en/about.html')?.locale).toBe('en')
    expect(byHtml.get('en/about.html')?.routePattern).toBe('/about')
    expect(byHtml.get('en/blog/en/note.html')?.routePattern).toBe('/blog/en/note')

    // Same-priority conflict in root groups still throws ROUTE_CONFLICT
    const conflictRoot = createTempProject({
      'src/pages/(a)/dup.vue': '<template>A</template>\n',
      'src/pages/(b)/dup.vue': '<template>B</template>\n',
    })
    await expect(
      scanPages(conflictRoot, 'src/pages', false, undefined, undefined, undefined, {
        i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] },
      }),
    ).rejects.toThrow(/Route output conflict/)
  })

  it('keeps content extensions non-fanned-out and inherits/replaces layouts at matching depth', async () => {
    const root = createTempProject({
      'src/pages/layout.vue': '<template><div class="root"><slot /></div></template>\n',
      'src/pages/blog/layout.vue': '<template><div class="blog"><slot /></div></template>\n',
      'src/pages/docs/layout.vue': '<template><div class="docs"><slot /></div></template>\n',
      'src/pages/en/docs/layout.vue': '<template><div class="en-docs"><slot /></div></template>\n',
      'src/pages/blog/a.md': '# ZH Blog A\n',
      'src/pages/en/blog/a.md': '# EN Blog A\n',
      'src/pages/en/docs/guide.md': '# EN Guide\n',
      'src/pages/en/docs/bare.md': '---\nlayout: false\n---\n# Bare\n',
    })

    const routes = await scanPages(
      root,
      'src/pages',
      false,
      undefined,
      undefined,
      [createMockMarkdownExtension()],
      { i18n: { defaultLocale: 'zh', locales: ['zh', 'en'] } },
    )

    const byHtml = new Map(routes.map((r) => [r.htmlFileName, r]))
    expect([...byHtml.keys()].sort()).toEqual([
      'blog/a.html',
      'en/blog/a.html',
      'en/docs/bare.html',
      'en/docs/guide.html',
    ])

    const relLayouts = (files: readonly string[] | undefined) =>
      (files ?? []).map((f) => path.relative(root, f).split(path.sep).join('/'))

    expect(relLayouts(byHtml.get('en/blog/a.html')?.layouts)).toEqual([
      'src/pages/layout.vue',
      'src/pages/blog/layout.vue',
    ])
    // Same-depth en/docs/layout.vue replaces (does not nest) root docs/layout.vue
    expect(relLayouts(byHtml.get('en/docs/guide.html')?.layouts)).toEqual([
      'src/pages/layout.vue',
      'src/pages/en/docs/layout.vue',
    ])
    expect(relLayouts(byHtml.get('en/docs/bare.html')?.layouts)).toEqual([])
    expect(relLayouts(byHtml.get('en/docs/bare.html')?.inheritedLayouts)).toEqual([
      'src/pages/layout.vue',
      'src/pages/en/docs/layout.vue',
    ])
    expect(byHtml.get('en/docs/guide.html')?.routePattern).toBe('/docs/guide')
    expect(byHtml.get('en/docs/guide.html')?.locale).toBe('en')
  })

  it('loads .paths.ts once, calls definePaths({ locale }) per allowed locale, and supports locales: false / subset', async () => {
    const root = createTempProject({
      'src/pages/index.vue': '<template>Home</template>\n',
      'src/pages/playground/index.vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: false })
</script>
<template>Playground</template>
`,
      'src/pages/docs/[slug].vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><h1>{{ title }}</h1></template>
`,
      'src/pages/docs/[slug].paths.ts': `export default ({ locale }: { locale?: string }) => {
  if (locale === 'en') {
    return [{ params: { slug: 'intro' }, props: { title: 'Intro EN' } }]
  }
  return [
    { params: { slug: 'intro' }, props: { title: 'Intro ZH' } },
    { params: { slug: 'zh-only' }, props: { title: 'ZH Only' } },
  ]
}
`,
      'src/pages/zh-only/[id].vue': `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ locales: ['zh'] })
</script>
<template>ZH only batch</template>
`,
      'src/pages/zh-only/[id].paths.ts': `export default ({ locale }: { locale?: string }) => [
  { params: { id: locale ?? 'none' } },
]
`,
    })

    const loadCounts = new Map<string, number>()
    const calledLocales: string[] = []
    const loadModule = async (filePath: string): Promise<Record<string, unknown>> => {
      loadCounts.set(filePath, (loadCounts.get(filePath) ?? 0) + 1)
      if (filePath.endsWith(path.join('docs', '[slug].paths.ts'))) {
        return {
          default: ({ locale }: { locale?: string }) => {
            calledLocales.push(`docs:${locale}`)
            if (locale === 'en') {
              return [{ params: { slug: 'intro' }, props: { title: 'Intro EN' } }]
            }
            return [
              { params: { slug: 'intro' }, props: { title: 'Intro ZH' } },
              { params: { slug: 'zh-only' }, props: { title: 'ZH Only' } },
            ]
          },
        }
      }
      return {
        default: ({ locale }: { locale?: string }) => {
          calledLocales.push(`zh-only:${locale}`)
          return [{ params: { id: locale ?? 'none' } }]
        },
      }
    }

    const routes = await scanPages(root, 'src/pages', false, undefined, loadModule, undefined, {
      i18n: { defaultLocale: 'zh', locales: ['zh', 'en'], prefixDefaultLocale: true },
    })

    expect([...loadCounts.values()]).toEqual([1, 1])
    expect(calledLocales).toEqual(['docs:zh', 'docs:en', 'zh-only:zh'])

    const byHtml = new Map(routes.map((r) => [r.htmlFileName, r]))
    expect([...byHtml.keys()].sort()).toEqual([
      'en/docs/intro.html',
      'en/index.html',
      'playground/index.html',
      'zh/docs/intro.html',
      'zh/docs/zh-only.html',
      'zh/index.html',
      'zh/zh-only/zh.html',
    ])
    expect(byHtml.get('playground/index.html')?.unlocalized).toBe(true)
    expect(byHtml.get('playground/index.html')?.locale).toBe('zh')
  })

  it('generates logical deduplicated routes.d.ts and inferred Content Mapper d.ts with locales union', () => {
    const root = createTempProject({
      'src/pages/index.vue': '<template>Home</template>\n',
      'src/pages/blog/a.md': '# A\n',
      'src/pages/en/blog/a.md': '# A EN\n',
      'src/pages/en/only-en.md': '# Only EN\n',
      'src/pages/en/about.vue': '<template>About EN</template>\n',
    })

    const collected = collectRouteTypePatterns(
      root,
      'src/pages',
      [createMockMarkdownExtension()],
      ['zh', 'en'],
    )
    expect(collected.patterns).toEqual(['/', '/about', '/blog/a', '/only-en'])

    const dts = generateRoutesDtsContent(collected.patterns, ['zh', 'en'])
    expect(dts).toContain(`export type VueStaticLocale = "zh" | "en"`)
    expect(dts).toContain(`locales: VueStaticLocale`)
    expect(dts).not.toContain(`"/en/`)

    const inferred = generateInferredRoutesDtsContent(
      collected.patterns,
      'vite-plugin-vue-static/client',
      ['zh', 'en'],
    )
    expect(inferred).toContain(`locales: "zh" | "en"`)
    expect(fs.existsSync(path.join(root, 'src/pages/en/only-en.md'))).toBe(true)
  })
})
