import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createStaticDataResolver } from '../../src/resolver.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('oxc-resolver integration in vite-plugin-vue-static', () => {
  it('resolves conditional exports, nested wildcards, array fallbacks, #imports, extensionAlias, RegExp/string aliases, and filters node_modules JS vs .vue', () => {
    const root = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/vite-matrix',
          type: 'module',
          exports: {
            '.': {
              types: './src/index.d.ts',
              import: './src/index.ts',
              default: './src/fallback.js',
            },
            './features/*/entry': {
              browser: './src/features/*/index.ts',
              default: './src/features/*/fallback.ts',
            },
            './arr/*': [{ 'nonexistent-cond': './src/nope/*.ts' }, './src/arr/*.mts'],
            './types-only': './src/types-only.d.ts',
            './private/*': null,
          },
          imports: {
            '#env': {
              development: './src/env/dev.ts',
              default: './src/env/prod.ts',
            },
            '#helpers/*': [{ 'unknown-cond': './src/nope/*.ts' }, './src/helpers/*.ts'],
            '#vendor-pkg': 'ext-js-lib',
          },
        },
        null,
        2,
      ),
      'src/index.d.ts': 'export declare const ok: boolean\n',
      'src/index.ts': 'export const ok = true\n',
      'src/types-only.d.ts': 'export type Secret = string\n',
      'src/features/search/index.ts': 'export const search = true\n',
      'src/arr/entry.mts': 'export const entry = 1\n',
      'src/env/dev.ts': 'export const env = "dev"\n',
      'src/helpers/format.ts': 'export const fmt = (v: string) => v\n',
      'src/helpers/alt.mts': 'export const alt = 2\n',
      'src/widgets/index.vue': '<template><section /></template>\n',
      'src/override/btn.vue': '<template><button /></template>\n',
      'src/custom/data.ts': 'export const value = 7\n',
      'node_modules/ext-js-lib/package.json': JSON.stringify({
        name: 'ext-js-lib',
        type: 'module',
        exports: { '.': './index.js' },
      }),
      'node_modules/ext-js-lib/index.js': 'export const ext = 1\n',
      'node_modules/@demo/ui-kit/package.json': JSON.stringify({
        name: '@demo/ui-kit',
        type: 'module',
        exports: {
          './Badge': './src/Badge.vue',
          './Footer.vue': './src/Footer.vue',
          './runtime': './src/runtime.js',
        },
      }),
      'node_modules/@demo/ui-kit/src/Badge.vue': '<template><span /></template>\n',
      'node_modules/@demo/ui-kit/src/Footer.vue': '<template><footer /></template>\n',
      'node_modules/@demo/ui-kit/src/runtime.js': 'export const rt = 1\n',
      'src/pages/index.vue': '<template><main /></template>\n',
    })

    const importer = path.join(root, 'src/pages/index.vue')
    const resolver = createStaticDataResolver({
      root,
      aliases: [
        { find: /^@re\/(.*)/, replacement: `${path.join(root, 'src/override')}/$1` },
        { find: '~/', replacement: `${path.join(root, 'src')}/` },
        { find: 'custom-pkg', replacement: './src/custom' },
      ],
    })

    expect(resolver.resolveImport('@acme/vite-matrix', importer)).toBe(
      path.join(root, 'src/index.ts'),
    )
    expect(resolver.resolveImport('@acme/vite-matrix/features/search/entry', importer)).toBe(
      path.join(root, 'src/features/search/index.ts'),
    )
    expect(resolver.resolveImport('@acme/vite-matrix/arr/entry', importer)).toBe(
      path.join(root, 'src/arr/entry.mts'),
    )
    expect(resolver.resolveImport('@acme/vite-matrix/types-only', importer)).toBeNull()
    expect(resolver.resolveImport('@acme/vite-matrix/private/a', importer)).toBeNull()

    expect(resolver.resolveImport('#env', importer)).toBe(path.join(root, 'src/env/dev.ts'))
    expect(resolver.resolveImport('#helpers/format', importer)).toBe(
      path.join(root, 'src/helpers/format.ts'),
    )
    expect(resolver.resolveImport('#vendor-pkg', importer)).toBeNull()

    expect(resolver.resolveImport('../helpers/format.js', importer)).toBe(
      path.join(root, 'src/helpers/format.ts'),
    )
    expect(resolver.resolveImport('../helpers/alt.js', importer)).toBe(
      path.join(root, 'src/helpers/alt.mts'),
    )
    expect(resolver.resolveImport('../helpers/alt.mjs', importer)).toBe(
      path.join(root, 'src/helpers/alt.mts'),
    )
    expect(resolver.resolveImport('../widgets', importer)).toBe(
      path.join(root, 'src/widgets/index.vue'),
    )

    expect(resolver.resolveImport('@re/btn', importer)).toBe(
      path.join(root, 'src/override/btn.vue'),
    )
    expect(resolver.resolveImport('~/helpers/format.js', importer)).toBe(
      path.join(root, 'src/helpers/format.ts'),
    )
    expect(resolver.resolveImport('custom-pkg/data', importer)).toBe(
      path.join(root, 'src/custom/data.ts'),
    )
    expect(resolver.resolveImport('@/index', importer)).toBe(path.join(root, 'src/index.ts'))
    expect(resolver.resolveImport('/src/index', importer)).toBe(path.join(root, 'src/index.ts'))

    expect(resolver.resolveImport('@demo/ui-kit/Footer.vue', importer)).toBe(
      path.join(root, 'node_modules/@demo/ui-kit/src/Footer.vue'),
    )
    expect(resolver.resolveImport('@demo/ui-kit/Badge', importer)).toBe(
      path.join(root, 'node_modules/@demo/ui-kit/src/Badge.vue'),
    )
    expect(resolver.resolveImport('@demo/ui-kit/runtime', importer)).toBeNull()
    expect(resolver.resolveImport('ext-js-lib', importer)).toBeNull()

    // Explicit `@` alias disables default `@/` -> `<root>/src/` fallback
    const overridden = createStaticDataResolver({
      root,
      aliases: [{ find: '@', replacement: path.join(root, 'src/custom') }],
    })
    expect(overridden.resolveImport('@/data', importer)).toBe(path.join(root, 'src/custom/data.ts'))
    expect(overridden.resolveImport('@/index', importer)).toBeNull()
  })

  it('builds a site using RegExp aliases, extensionAlias .js -> .ts, workspace exports, and node_modules .vue packages end-to-end', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/regex-e2e',
          type: 'module',
          exports: {
            './card': {
              types: './src/components/Card.d.ts',
              import: './src/components/Card.vue',
            },
          },
        },
        null,
        2,
      ),
      'node_modules/@demo/mail-ui/package.json': JSON.stringify({
        name: '@demo/mail-ui',
        type: 'module',
        exports: { './Badge.vue': './Badge.vue' },
      }),
      'node_modules/@demo/mail-ui/Badge.vue': `<script setup lang="ts">
const { text } = defineProps<{ text: string }>()
</script>
<template>
  <span class="mail-badge">{{ text }}</span>
</template>
`,
      'src/components/Card.d.ts': 'export default {}\n',
      'src/components/Card.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <section class="self-card"><h2>{{ title }}</h2></section>
</template>
`,
      'index.html': `<!doctype html>
<html lang="en"><head><title>RegExp Alias Build</title></head><body></body></html>
`,
      'src/data/label.ts': `export const LABEL = 'Resolved Via RegExp'\n`,
      'src/utils/shout.ts': `export function shout(v: string): string { return v.toUpperCase() }\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { LABEL } from '@re-data/label.js'
import { shout } from '../utils/shout.js'
import MailBadge from '@demo/mail-ui/Badge.vue'
import SelfCard from '@acme/regex-e2e/card'

const msg = ref(LABEL)
function trigger() {
  msg.value = shout(msg.value)
}
</script>
<template>
  <main>
    <SelfCard :title="LABEL" />
    <MailBadge :text="LABEL" />
    <button type="button" @click="trigger">{{ msg }}</button>
  </main>
</template>
`,
    })

    const dist = path.join(root, 'dist')
    await runBuild({
      root,
      resolve: {
        alias: [
          { find: /^@re-data\/(.*)/, replacement: `${path.join(root, 'src/data')}/$1` },
          { find: '@', replacement: path.join(root, 'src') },
        ],
      },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    assertValidStaticLinks(files, (rel) => read(dist, rel))

    const html = read(dist, 'index.html')
    expect(html).toContain('<section class="self-card">')
    expect(html).toContain('<h2>Resolved Via RegExp</h2>')
    expect(html).toContain('<span class="mail-badge">Resolved Via RegExp</span>')
    expect(files).toContain('assets/js/utils/shout.js')
    expect(
      files.filter(
        (f) => f.startsWith('assets/js/vendor/') && !/^assets\/js\/vendor\/reactivity-/.test(f),
      ),
    ).toEqual([])
  })

  it('resolves non-hoisted transitive .vue deps from pnpm-symlinked node_modules packages while keeping symlinked JS external', () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'pnpm-symlink-app', type: 'module' }, null, 2),
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/icons/package.json': JSON.stringify({
        name: '@demo/icons',
        type: 'module',
        exports: { './Star.vue': './Star.vue' },
      }),
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/icons/Star.vue':
        '<template><svg /></template>\n',
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/package.json': JSON.stringify({
        name: '@demo/ui',
        type: 'module',
        exports: { './Card.vue': './Card.vue', './util': './util.js' },
      }),
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/Card.vue':
        '<template><div /></template>\n',
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/util.js': 'export const u = 1\n',
      'src/pages/index.vue': '<template><main /></template>\n',
    })

    const linkType = process.platform === 'win32' ? 'junction' : 'dir'
    fs.mkdirSync(path.join(root, 'node_modules/@demo'), { recursive: true })
    fs.symlinkSync(
      path.join(root, 'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui'),
      path.join(root, 'node_modules/@demo/ui'),
      linkType,
    )

    const resolver = createStaticDataResolver({ root })
    const pageImporter = path.join(root, 'src/pages/index.vue')
    const realCardPath = path.join(
      root,
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/Card.vue',
    )
    const realStarPath = path.join(
      root,
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/icons/Star.vue',
    )

    expect(resolver.resolveImport('@demo/ui/Card.vue', pageImporter)).toBe(realCardPath)
    expect(resolver.resolveImport('@demo/icons/Star.vue', realCardPath)).toBe(realStarPath)
    expect(resolver.resolveImport('@demo/ui/util', pageImporter)).toBeNull()
  })
})
