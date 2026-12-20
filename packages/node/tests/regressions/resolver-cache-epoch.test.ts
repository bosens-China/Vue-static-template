import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, createCompiler, createNodeResolver } from '../../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-epoch-')))
  tempDirs.push(dir)
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node JSON pkg imports, LOCAL_EXTENSIONS, cache isolation & V8 epoch', () => {
  it('loads .json subpaths from node_modules inside .ts static data without ERR_IMPORT_ATTRIBUTE_MISSING and tracks transitive usedFiles', async () => {
    const rootDir = createFixture({
      'package.json': JSON.stringify({ name: 'json-pkg-demo', type: 'module' }),
      'node_modules/acme-tokens/package.json': JSON.stringify({
        name: 'acme-tokens',
        exports: {
          './palette.json': './palette.json',
          './extra.json': './extra.json',
        },
      }),
      'node_modules/acme-tokens/palette.json': JSON.stringify({
        brand: 'Emerald',
        primary: '#10b981',
      }),
      'node_modules/acme-tokens/extra.json': JSON.stringify({ badge: 'Pro' }),
      'src/snippets/banner.txt': 'Banner Raw',
      'src/data/leaf.json': JSON.stringify({ suffix: '2026' }),
      'src/data/helper.mts': `import leaf from './leaf.json'
import rawBanner from '../snippets/banner.txt?raw'
export const combined = leaf.suffix + ':' + rawBanner
`,
      'src/data/theme.ts': `import palette, { primary } from 'acme-tokens/palette.json'
import { combined } from './helper.mjs'

const extra = await import('acme-tokens/extra.json')
export const summary = \`\${palette.brand}|\${primary}|\${extra.badge}|\${combined}\`
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { summary } from '@/data/theme'
</script>
<template><p>{{ summary }}</p></template>
`,
    })

    const compiler = createCompiler({ rootDir })
    const first = await compiler.compile('src/pages/index.vue')
    const second = await compiler.compile('src/pages/index.vue')

    for (const res of [first, second]) {
      expect(res.html).toContain('<p>Emerald|#10b981|Pro|2026:Banner Raw</p>')
      expect(res.usedFiles).toContain(path.join(rootDir, 'src/data/theme.ts'))
      expect(res.usedFiles).toContain(path.join(rootDir, 'src/data/helper.mts'))
      expect(res.usedFiles).toContain(path.join(rootDir, 'src/data/leaf.json'))
      expect(res.usedFiles).toContain(path.join(rootDir, 'src/snippets/banner.txt'))
      expect(res.usedFiles).toContain(path.join(rootDir, 'node_modules/acme-tokens/palette.json'))
      expect(res.usedFiles).toContain(path.join(rootDir, 'node_modules/acme-tokens/extra.json'))
    }
  })

  it('prioritizes .mjs/.js/.cjs before .json in LOCAL_EXTENSIONS to match Vite', async () => {
    const rootDir = createFixture({
      'src/data/config.js': `export const source = 'from-js'\n`,
      'src/data/config.json': JSON.stringify({ source: 'from-json' }),
      'src/data/legacy.cjs': `module.exports = { kind: 'from-cjs' }\n`,
      'src/data/legacy.json': JSON.stringify({ kind: 'from-json' }),
      'src/pages/index.vue': `<script setup lang="ts">
import { source } from '../data/config'
import { kind } from '../data/legacy'
</script>
<template><p>{{ source }} / {{ kind }}</p></template>
`,
    })

    const res = await compileFile('src/pages/index.vue', { rootDir })
    expect(res.html).toContain('<p>from-js / from-cjs</p>')
  })

  it('threads caller rootPrefix into .ts static data resolveAssetUrl, caches per (rootDir, alias, resolveAssetUrl), and isolates distinct hooks', async () => {
    const evalKey = `__vst_asset_hook_eval_${Date.now()}`
    const rootDir = createFixture({
      'src/assets/hero.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      'src/data/hero.ts': `import heroUrl from '../assets/hero.svg'
const g = globalThis as Record<string, number>
g[${JSON.stringify(evalKey)}] = (g[${JSON.stringify(evalKey)}] ?? 0) + 1
export const banner = heroUrl
`,
      'src/pages/nested/page.vue': `<script setup lang="ts">
import { banner } from '@/data/hero'
</script>
<template><img :src="banner" alt="Hero" /></template>
`,
    })

    let hookACalls = 0
    const resolveAssetUrlA = (fp: string, opts: { rootPrefix: string; mode: string }) => {
      hookACalls += 1
      return `${opts.rootPrefix}static-a/${opts.mode}/${path.basename(fp)}`
    }
    const resolveAssetUrlB = (fp: string, opts: { rootPrefix: string; mode: string }) =>
      `${opts.rootPrefix}static-b/${opts.mode}/${path.basename(fp)}`

    try {
      const compiler = createCompiler({ rootDir, resolveAssetUrl: resolveAssetUrlA })
      const nestedRes1 = await compiler.compile('src/pages/nested/page.vue', {
        rootPrefix: '../../',
      })
      const nestedRes2 = await compiler.compile('src/pages/nested/page.vue', {
        rootPrefix: '../../',
      })
      expect(nestedRes1.html).toContain('src="../../static-a/asset/hero.svg"')
      expect(nestedRes2.html).toContain('src="../../static-a/asset/hero.svg"')
      // Identical (rootDir, alias, resolveAssetUrl, rootPrefix) reuses cached resolver + dataCache!
      expect(hookACalls).toBe(1)
      expect((globalThis as Record<string, number>)[evalKey]).toBe(1)

      const rootRes = await compiler.compile('src/pages/nested/page.vue', { rootPrefix: './' })
      expect(rootRes.html).toContain('src="./static-a/asset/hero.svg"')

      // Distinct resolveAssetUrl function reference gets an isolated resolver instance
      const otherHookRes = await compiler.compile('src/pages/nested/page.vue', {
        rootPrefix: '../../',
        resolveAssetUrl: resolveAssetUrlB,
      })
      expect(otherHookRes.html).toContain('src="../../static-b/asset/hero.svg"')

      const prebuiltResolver = createNodeResolver({ rootDir, resolveAssetUrl: resolveAssetUrlA })
      const withPrebuilt = await compileFile('src/pages/nested/page.vue', {
        rootDir,
        resolver: prebuiltResolver,
        rootPrefix: '/cdn/',
      })
      expect(withPrebuilt.html).toContain('src="/cdn/static-a/asset/hero.svg"')
    } finally {
      delete (globalThis as Record<string, number | undefined>)[evalKey]
    }
  })

  it('isolates CompilePageCache per resolver via WeakMap when alias overrides change between compiler.compile calls', async () => {
    const rootDir = createFixture({
      'src/variant-a/types.ts': `export interface BoxProps { title?: string; consumedByA?: string }\n`,
      'src/variant-b/types.ts': `export interface BoxProps { title?: string; consumedByB?: string }\n`,
      'src/variant-a/info.ts': `export const tag = 'Variant-A'\n`,
      'src/variant-b/info.ts': `export const tag = 'Variant-B'\n`,
      'src/variant-a/useBadge.ts': `import { ref } from '@vue-static-template/node'
export function useBadge() { return { badge: ref('badge-A') } }
`,
      'src/variant-b/useBadge.ts': `import { ref } from '@vue-static-template/node'
export function useBadge() { return { badge: ref('badge-B') } }
`,
      'src/components/Box.vue': `<script setup lang="ts">
import type { BoxProps } from '#variant/types'
const { title = 'box' } = defineProps<BoxProps>()
</script>
<template><div class="box">{{ title }}</div></template>
`,
      'src/pages/entry.vue': `<script setup lang="ts">
import { tag } from '#variant/info'
import { useBadge } from '#variant/useBadge'
import Box from '../components/Box.vue'
const { badge } = useBadge()
</script>
<template><main><h1>{{ tag }}</h1><p>{{ badge }}</p><Box title="hi" consumed-by-a="a" consumed-by-b="b" /></main></template>
`,
    })

    const compiler = createCompiler({ rootDir })

    const resA = await compiler.compile('src/pages/entry.vue', {
      alias: { '#variant': './src/variant-a' },
    })
    const resB = await compiler.compile('src/pages/entry.vue', {
      alias: { '#variant': './src/variant-b' },
    })

    expect(resA.html).toContain('<h1>Variant-A</h1>')
    // Under variant-a, consumedByA is a declared prop (not fallen through), while consumed-by-b falls through!
    expect(resA.html).not.toContain('consumed-by-a=')
    expect(resA.html).toContain('consumed-by-b="b"')
    expect(resA.files['assets/js/composables/use-badge.js']).toContain('badge-A')

    expect(resB.html).toContain('<h1>Variant-B</h1>')
    // Under variant-b, consumedByB is a declared prop (not fallen through), while consumed-by-a falls through!
    expect(resB.html).toContain('consumed-by-a="a"')
    expect(resB.html).not.toContain('consumed-by-b=')
    expect(resB.files['assets/js/composables/use-badge.js']).toContain('badge-B')
  })

  it('forces V8 to re-evaluate unchanged .ts and .cjs static data modules reading external disk files after clearCache()', async () => {
    const evalCounterKey = `__vst_cjs_eval_${Date.now()}`
    const rootDir = createFixture({
      'src/data/external.txt': 'disk-v1',
      'src/data/sub.cjs': `const fs = require('node:fs')
const path = require('node:path')
module.exports = () => fs.readFileSync(path.join(__dirname, 'external.txt'), 'utf-8').trim()
`,
      'src/data/legacy.cjs': `const g = globalThis
g[${JSON.stringify(evalCounterKey)}] = (g[${JSON.stringify(evalCounterKey)}] || 0) + 1
const readSub = require('./sub.cjs')
module.exports = { cjsVal: 'cjs:' + readSub() }
`,
      'src/data/reader.ts': `import fs from 'node:fs'
import path from 'node:path'
import legacy, { cjsVal } from './legacy.cjs'

const { dirname } = import.meta
const raw = fs.readFileSync(path.join(dirname, 'external.txt'), 'utf-8').trim()
export const combined = \`ts:\${raw}|\${cjsVal}|\${legacy.cjsVal}\`
`,
      'src/pages/report.vue': `<script setup lang="ts">
import { combined } from '../data/reader'
import directLegacy from '../data/legacy.cjs'
</script>
<template><div>{{ combined }}|direct:{{ directLegacy.cjsVal }}</div></template>
`,
    })

    const compiler = createCompiler({ rootDir })
    try {
      const first = await compiler.compile('src/pages/report.vue')
      expect(first.html).toContain('ts:disk-v1|cjs:disk-v1|cjs:disk-v1|direct:cjs:disk-v1')
      expect((globalThis as Record<string, number>)[evalCounterKey]).toBe(1)
      expect(first.usedFiles).toContain(path.join(rootDir, 'src/data/legacy.cjs'))
      expect(first.usedFiles).toContain(path.join(rootDir, 'src/data/sub.cjs'))

      // Modify ONLY external.txt — reader.ts, legacy.cjs, sub.cjs, and report.vue remain unchanged!
      fs.writeFileSync(path.join(rootDir, 'src/data/external.txt'), 'disk-v2', 'utf-8')

      const stillCached = await compiler.compile('src/pages/report.vue')
      expect(stillCached.html).toContain('ts:disk-v1|cjs:disk-v1|cjs:disk-v1|direct:cjs:disk-v1')

      compiler.clearCache()

      const refreshed = await compiler.compile('src/pages/report.vue')
      expect(refreshed.html).toContain('ts:disk-v2|cjs:disk-v2|cjs:disk-v2|direct:cjs:disk-v2')
      expect((globalThis as Record<string, number>)[evalCounterKey]).toBe(2)

      // Pre-built createNodeResolver passed into createCompiler also clears tracked .cjs cache on clearCache()
      const customCompiler = createCompiler({
        rootDir,
        resolver: createNodeResolver({ rootDir }),
      })
      const pre1 = await customCompiler.compile('src/pages/report.vue')
      expect(pre1.html).toContain('direct:cjs:disk-v2')
      fs.writeFileSync(path.join(rootDir, 'src/data/external.txt'), 'disk-v3', 'utf-8')
      customCompiler.clearCache()
      const pre2 = await customCompiler.compile('src/pages/report.vue')
      expect(pre2.html).toContain('ts:disk-v3|cjs:disk-v3|cjs:disk-v3|direct:cjs:disk-v3')
    } finally {
      delete (globalThis as Record<string, number | undefined>)[evalCounterKey]
    }
  })
})
