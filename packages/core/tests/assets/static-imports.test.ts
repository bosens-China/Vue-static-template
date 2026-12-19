import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePage as compilePageBrowser } from '../../src/browser.js'
import { VueStaticCompileError, type StaticDataResolver } from '../../src/types.js'
import { createMemoryResolver } from '../helpers.js'

describe('script setup side-effect CSS, ?raw, ?url, ?inline, and static asset imports', () => {
  it('deduplicates side-effect CSS imports per page before component/page styles with 0 B JS (Node & Browser)', async () => {
    const resolver = createMemoryResolver({
      '/src/styles/prose.css': '.prose { max-width: 65ch; line-height: 1.7; }',
      '/src/styles/a/theme.css': '.theme-a { color: red; }',
      '/src/styles/b/theme.css': '.theme-b { color: blue; }',
      '/src/components/Card.vue': `<script setup lang="ts">
import '../styles/prose.css'
import '../styles/a/theme.css'
</script>
<template><article class="prose theme-a"><slot /></article></template>
<style scoped>
.prose { padding: 12px; }
</style>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import '../styles/prose.css'
import '../styles/b/theme.css'
import Card from '../components/Card.vue'
</script>
<template>
  <main class="prose theme-b"><Card>Hello</Card></main>
</template>
<style>
main { margin: 0 auto; }
</style>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({ entryFile: '/src/pages/index.vue', resolver, format: false })
      expect(res.scripts).toHaveLength(0)

      const styleNames = res.styles.map((s) => s.fileName)
      expect(styleNames).toEqual([
        'assets/css/shared/prose.css',
        'assets/css/shared/theme.css',
        'assets/css/shared/theme-2.css',
        'assets/css/components/card.css',
        'assets/css/pages/index.css',
      ])
      expect(res.styles[0]?.sourceFile).toBe('/src/styles/prose.css')
      expect(res.styles[0]?.code).toContain('max-width: 65ch')
      expect(res.usedFiles).toContain('/src/styles/prose.css')
      expect(res.usedFiles).toContain('/src/styles/a/theme.css')
      expect(res.usedFiles).toContain('/src/styles/b/theme.css')
    }
  })

  it('supports ?raw, ?inline, ?url, and static asset imports with rootPrefix (Node & Browser)', async () => {
    const baseResolver = createMemoryResolver({
      '/src/components/Demo.vue': `<template><button>Hi</button></template>`,
      '/src/assets/logo.png': 'PNG_BYTES',
      '/src/assets/icon.svg': '<svg><circle r="4"/></svg>',
      '/src/docs/manual.pdf': 'PDF_BYTES',
      '/src/pages/docs/guide.vue': `<script setup lang="ts">
import rawDemo from '../../components/Demo.vue?raw'
import logoUrl from '../../assets/logo.png'
import manualUrl from '../../docs/manual.pdf?url'
import iconDataUri from '../../assets/icon.svg?inline'
</script>
<template>
  <section>
    <img :src="logoUrl" alt="logo" />
    <img :src="iconDataUri" alt="icon" />
    <a :href="manualUrl">PDF</a>
    <pre><code>{{ rawDemo }}</code></pre>
  </section>
</template>`,
    })

    const calls: Array<{ filePath: string; rootPrefix: string; mode: string }> = []
    const resolver: StaticDataResolver = {
      ...baseResolver,
      readBinaryFile: (fp) => new TextEncoder().encode(baseResolver.readFile(fp)),
      resolveAssetUrl(filePath, opts) {
        calls.push({ filePath, rootPrefix: opts.rootPrefix, mode: opts.mode })
        if (opts.mode === 'inline') return `data:image/svg+xml;base64,INLINE`
        const name = filePath.slice(filePath.lastIndexOf('/') + 1)
        return `${opts.rootPrefix}assets/images/${name}`
      },
    }

    for (const runCompile of [compilePage, compilePageBrowser]) {
      calls.length = 0
      const res = await runCompile({
        entryFile: '/src/pages/docs/guide.vue',
        rootPrefix: '../',
        resolver,
        format: false,
      })

      expect(res.scripts).toHaveLength(0)
      expect(res.html).toContain('src="../assets/images/logo.png"')
      expect(res.html).toContain('src="data:image/svg+xml;base64,INLINE"')
      expect(res.html).toContain('href="../assets/images/manual.pdf"')
      expect(res.html).toContain('&lt;template&gt;&lt;button&gt;Hi&lt;/button&gt;&lt;/template&gt;')
      expect(calls).toEqual([
        { filePath: '/src/assets/logo.png', rootPrefix: '../', mode: 'asset' },
        { filePath: '/src/docs/manual.pdf', rootPrefix: '../', mode: 'url' },
        { filePath: '/src/assets/icon.svg', rootPrefix: '../', mode: 'inline' },
      ])
      expect(res.usedFiles).toContain('/src/components/Demo.vue')
      expect(res.usedFiles).toContain('/src/assets/logo.png')
    }

    // Fallback without resolveAssetUrl still encodes data URI in both Node and Browser
    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/docs/guide.vue',
        resolver: baseResolver,
        format: false,
      })
      expect(res.html).toContain('src="data:image/png;base64,')
      expect(res.html).toContain('src="data:image/svg+xml;base64,')
      expect(res.html).toContain('href="data:application/pdf;base64,')
    }
  })

  it('throws clear compile errors on unsupported CSS Module, ?worker, ?init, virtual:*, and missing files', async () => {
    const cases: Array<{ code: string; sfc: string }> = [
      {
        code: 'UNSUPPORTED_CSS_IMPORT',
        sfc: `<script setup lang="ts">\nimport styles from './a.css'\n</script><template><div>{{ styles }}</div></template>`,
      },
      {
        code: 'UNSUPPORTED_VITE_IMPORT',
        sfc: `<script setup lang="ts">\nimport MyWorker from './calc.ts?worker'\nvoid MyWorker\n</script><template><div /></template>`,
      },
      {
        code: 'UNSUPPORTED_VITE_IMPORT',
        sfc: `<script setup lang="ts">\nimport initWasm from './math.wasm?init'\nvoid initWasm\n</script><template><div /></template>`,
      },
      {
        code: 'UNSUPPORTED_VITE_IMPORT',
        sfc: `<script setup lang="ts">\nimport routes from 'virtual:custom-routes'\n</script><template><div>{{ routes }}</div></template>`,
      },
      {
        code: 'STYLE_IMPORT_NOT_FOUND',
        sfc: `<script setup lang="ts">\nimport './missing.css'\n</script><template><div /></template>`,
      },
      {
        code: 'STATIC_ASSET_NOT_FOUND',
        sfc: `<script setup lang="ts">\nimport raw from './missing.txt?raw'\n</script><template><div>{{ raw }}</div></template>`,
      },
      {
        code: 'UNSUPPORTED_ASSET_NAMED_IMPORT',
        sfc: `<script setup lang="ts">\nimport { Icon } from './icon.svg'\n</script><template><div>{{ Icon }}</div></template>`,
      },
      {
        code: 'UNSUPPORTED_ASSET_NAMED_IMPORT',
        sfc: `<script setup lang="ts">\nimport { title } from './data.json?raw'\n</script><template><div>{{ title }}</div></template>`,
      },
    ]

    for (const c of cases) {
      const resolver = createMemoryResolver({ '/src/pages/index.vue': c.sfc })
      await expect(
        compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false }),
      ).rejects.toMatchObject({
        name: VueStaticCompileError.name,
        diagnostic: { code: c.code },
      })
    }
  })

  it('orders outer-to-inner layout [shared + component] before page [shared + component + pageOwn], preserving layout prefix even when page reuses layout styles', async () => {
    const resolver = createMemoryResolver({
      '/src/styles/reset.css': '*,*::before{box-sizing:border-box}',
      '/src/styles/prose.css': '.prose{line-height:1.7}',
      '/src/components/SharedNav.vue': `<template><nav class="nav">Nav</nav></template>
<style scoped>.nav{display:flex}</style>`,
      '/src/components/FirstBtn.vue': `<template><button class="btn">OK</button></template>
<style scoped>.btn{color:green}</style>`,
      '/src/components/ArticleBox.vue': `<script setup lang="ts">
import '../styles/prose.css'
</script>
<template><article class="prose"><slot /></article></template>
<style scoped>.prose{padding:8px}</style>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import '../styles/reset.css'
import SharedNav from '../components/SharedNav.vue'
</script>
<template><div class="shell"><SharedNav /><slot /></div></template>
<style>.shell{min-height:100vh}</style>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import '../styles/reset.css'
import SharedNav from '../components/SharedNav.vue'
import FirstBtn from '../components/FirstBtn.vue'
import ArticleBox from '../components/ArticleBox.vue'
</script>
<template><main><SharedNav /><FirstBtn /><ArticleBox>Body</ArticleBox></main></template>
<style>main{padding:16px}</style>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      layouts: ['/src/pages/layout.vue'],
      resolver,
      format: false,
    })

    expect(res.styles.map((s) => s.fileName)).toEqual([
      'assets/css/shared/reset.css',
      'assets/css/components/layout.css',
      'assets/css/components/shared-nav.css',
      'assets/css/shared/prose.css',
      'assets/css/components/first-btn.css',
      'assets/css/components/article-box.css',
      'assets/css/pages/index.css',
    ])
  })
})
