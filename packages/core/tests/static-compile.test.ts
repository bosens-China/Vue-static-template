import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc, type StaticDataResolver } from '../src/index.js'

function createMemoryResolver(
  files: Record<string, string>,
  dataModules: Record<string, Record<string, unknown>> = {},
): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('.')) return null
      const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(importer), specifier),
      )
      if (resolved in files || resolved in dataModules) {
        return resolved
      }
      return null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) {
        throw new Error(`Missing file: ${filePath}`)
      }
      return content
    },
    async loadStaticData(filePath) {
      if (filePath in dataModules) {
        return dataModules[filePath]!
      }
      if (filePath.endsWith('.json') && filePath in files) {
        return { default: JSON.parse(files[filePath]!) as unknown }
      }
      throw new Error(`Missing static data: ${filePath}`)
    },
  }
}

describe('Static SFC & multi-component compilation', () => {
  it('compiles <script setup lang="ts"> and template-only SFCs with zero JS output', async () => {
    const withScript = await compileSfc(
      `<script setup lang="ts">
const { title = '默认标题', href = 'https://example.com' } = defineProps<{
  title?: string
  href?: string
}>()
const uid = useId()
</script>
<template>
  <h1 :id="uid">{{ title }}</h1>
  <a :href>{{ title }}</a>
</template>`,
      '/src/Hero.vue',
    )

    const templateOnly = await compileSfc(
      `<template>
  <section class="banner">纯静态模板</section>
</template>`,
      '/src/Banner.vue',
    )

    expect(withScript.hasInteraction).toBe(false)
    expect(withScript.js).toBe('')
    expect(withScript.html).toContain('id="v-id-1"')
    expect(withScript.html).toContain('href="https://example.com"')
    expect(withScript.html).toContain('默认标题')
    expect(templateOnly.hasInteraction).toBe(false)
    expect(templateOnly.js).toBe('')
    expect(templateOnly.html).toContain('纯静态模板')
  })

  it('escapes {{ }} text, supports v-html, v-show, :class, :style, v-bind="obj", static v-if/v-for', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const unsafe = '<img src=x onerror=alert(1)>'
const rawHtml = '<strong>Safe HTML</strong>'
const attrs = { 'data-role': 'hero', disabled: false }
const mode = 'vip'
const hidden = false
const tags = ['快', '稳']
const meta = { author: 'Vue', year: 2026 }
</script>
<template>
  <section v-bind="attrs" :class="['box', { active: true }]" :style="{ fontSize: '16px' }">
    <p>{{ unsafe }}</p>
    <div v-html="rawHtml"></div>
    <span v-show="hidden">隐藏文本</span>
    <em v-if="mode === 'guest'">游客</em>
    <em v-else-if="mode === 'vip'">尊享会员</em>
    <em v-else>普通用户</em>
    <template>
      <ul>
        <li v-for="(tag, idx) in tags">{{ idx + 1 }}-{{ tag }}</li>
      </ul>
      <dl>
        <dd v-for="(val, key) in meta">{{ key }}:{{ val }}</dd>
      </dl>
      <span v-for="n in 3">{{ n }}</span>
    </template>
  </section>
</template>`,
      '/src/StaticFeatures.vue',
    )

    expect(res.hasInteraction).toBe(false)
    expect(res.js).toBe('')
    expect(res.html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(res.html).toContain('<strong>Safe HTML</strong>')
    expect(res.html).toContain('data-role="hero"')
    expect(res.html).not.toContain('disabled')
    expect(res.html).toContain('class="box active"')
    expect(res.html).toContain('font-size: 16px')
    expect(res.html).toContain('display: none')
    expect(res.html).toContain('尊享会员')
    expect(res.html).not.toContain('游客')
    expect(res.html).toContain('1-快')
    expect(res.html).toContain('2-稳')
    expect(res.html).toContain('author:Vue')
    expect(res.html).toContain('year:2026')
    expect(res.html).toContain('<span>1</span>')
    expect(res.html).toContain('<span>3</span>')
    expect(res.html).not.toContain('<!--[-->')
  })

  it('expands multi-component page with cross-file JSON, named/scoped slots, scoped CSS deduplication and zero JS', async () => {
    const resolver = createMemoryResolver({
      '/src/data/prizes.json': JSON.stringify([
        { id: 1, name: '一等奖', badge: '热门' },
        { id: 2, name: '二等奖', badge: '限定' },
      ]),
      '/src/components/LayoutCard.vue': `<script setup lang="ts">
defineSlots<{
  header(props: { label: string }): unknown
  default(): unknown
}>()
const { title = '卡片' } = defineProps<{ title?: string }>()
</script>
<template>
  <article class="layout-card">
    <header><slot name="header" :label="title">默认头部</slot></header>
    <div class="body"><slot /></div>
  </article>
</template>
<style scoped>
.layout-card {
  border: 1px solid #eee;

  header {
    font-weight: 700;
  }
}
</style>`,
      '/src/components/PrizeCard.vue': `<script setup lang="ts">
const { name, badge = '默认' } = defineProps<{ name: string; badge?: string }>()
</script>
<template>
  <div class="prize-card">
    <h3>{{ name }}</h3>
    <span class="badge">{{ badge }}</span>
  </div>
</template>
<style scoped>
.prize-card {
  padding: 12px;

  &:hover {
    border-color: red;
  }
}
</style>`,
      '/src/App.vue': `<script setup lang="ts">
import prizes from './data/prizes.json'
import LayoutCard from './components/LayoutCard.vue'
import PrizeCard from './components/PrizeCard.vue'
</script>
<template>
  <LayoutCard title="奖品列表">
    <template #header="{ label }">
      <h2>{{ label }}（共 {{ prizes.length }} 项）</h2>
    </template>
    <PrizeCard v-for="p in prizes" :name="p.name" :badge="p.badge" />
  </LayoutCard>
</template>
<style>
body {
  margin: 0;
}
</style>`,
    })

    const result = await compilePage({
      entryFile: '/src/App.vue',
      resolver,
    })

    // Pure static page -> ZERO scripts!
    expect(result.scripts).toHaveLength(0)
    expect(result.npmImports).toHaveLength(0)

    // HTML expanded cleanly
    expect(result.html).toContain('<h2>奖品列表（共 2 项）</h2>')
    expect(result.html).toContain('一等奖')
    expect(result.html).toContain('二等奖')
    expect(result.html).toContain('data-v-prize-card')
    expect(result.html).toContain('data-v-layout-card')
    expect(result.html).not.toContain('<!--[-->')

    // CSS split & deduplicated across 2 PrizeCard instances (Layout A)
    const styleNames = result.styles.map((s) => s.fileName)
    expect(styleNames).toContain('assets/css/pages/index.css')
    expect(styleNames).toContain('assets/css/components/layout-card.css')
    expect(styleNames).toContain('assets/css/components/prize-card.css')
    expect(styleNames.filter((n) => n === 'assets/css/components/prize-card.css')).toHaveLength(1)

    const prizeCss = result.styles.find(
      (s) => s.fileName === 'assets/css/components/prize-card.css',
    )!.code
    expect(prizeCss).toContain('.prize-card[data-v-prize-card]')
    expect(prizeCss).toContain('&:hover')

    const layoutCss = result.styles.find(
      (s) => s.fileName === 'assets/css/components/layout-card.css',
    )!.code
    expect(layoutCss).toContain('.layout-card[data-v-layout-card]')
    expect(layoutCss).toContain('header[data-v-layout-card]')

    expect(result.usedFiles).toContain('/src/App.vue')
    expect(result.usedFiles).toContain('/src/data/prizes.json')
    expect(result.usedFiles).toContain('/src/components/PrizeCard.vue')
  })

  it('auto-disambiguates colliding component kebab names with -2 suffix', async () => {
    const resolver = createMemoryResolver({
      '/src/a/Card.vue': `<template><div class="a">A</div></template><style scoped>.a { color: red; }</style>`,
      '/src/b/Card.vue': `<template><div class="b">B</div></template><style scoped>.b { color: blue; }</style>`,
      '/src/App.vue': `<script setup lang="ts">
import CardA from './a/Card.vue'
import CardB from './b/Card.vue'
</script>
<template>
  <CardA />
  <CardB />
</template>`,
    })

    const result = await compilePage({ entryFile: '/src/App.vue', resolver })
    const styleNames = result.styles.map((s) => s.fileName)
    expect(styleNames).toContain('assets/css/components/card.css')
    expect(styleNames).toContain('assets/css/components/card-2.css')
    expect(result.html).toContain('data-v-card')
    expect(result.html).toContain('data-v-card-2')
  })

  it('re-escapes HTML entities in static text nodes without breaking formatting or v-html', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const raw = '<em>raw html</em>'
const exprText = '<template> & <div>'
</script>
<template>
  <p>写法：<code>&lt;script&gt;</code> 与 A &amp; B</p>
  <p>{{ exprText }}</p>
  <div v-html="raw"></div>
</template>`,
      '/src/Entities.vue',
    )

    expect(res.hasInteraction).toBe(false)
    expect(res.html).toContain('<code>&lt;script&gt;</code>')
    expect(res.html).toContain('A &amp; B')
    expect(res.html).toContain('&lt;template&gt; &amp; &lt;div&gt;')
    expect(res.html).toContain('<em>raw html</em>')
  })
})
