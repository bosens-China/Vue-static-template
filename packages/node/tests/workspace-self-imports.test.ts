import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, createNodeResolver } from '../src/index.js'

const tempDirs: string[] = []

function createTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-node-self-import-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node workspace self-imports & custom aliases', () => {
  it('classifies package.json self-referenced composables and custom aliases as local modules without vendor leakage', async () => {
    const rootDir = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/node-ui',
          type: 'module',
          exports: {
            './composables/*': {
              import: './src/composables/*.ts',
              default: './src/composables/*.ts',
            },
          },
          imports: {
            '#utils/*': './src/utils/*.ts',
          },
        },
        null,
        2,
      ),
      'src/composables/useTip.ts': `import { ref } from '@vue-static-template/node'
export function useTip() {
  const msg = ref('hello')
  return { msg, set: (v: string) => { msg.value = v } }
}
`,
      'src/utils/fmt.ts': `export function fmt(v: string): string {
  return '[' + v + ']'
}
`,
      'src/data/title.ts': `export const TITLE = 'Node Self Import'
`,
      'src/components/Child.vue': `<script setup lang="ts">
import { useTip } from '../composables/useTip'

const { msg, set } = useTip()
</script>
<template>
  <button type="button" @click="set('child')">{{ msg }}</button>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { useTip } from '@acme/node-ui/composables/useTip'
import { fmt } from '#utils/fmt'
import { TITLE } from '~/data/title'
import Child from '../components/Child.vue'

const { msg, set } = useTip()
function onClick() {
  set(fmt('done'))
}
</script>
<template>
  <main>
    <h1>{{ TITLE }}</h1>
    <button type="button" @click="onClick">{{ msg }}</button>
    <Child />
  </main>
</template>
`,
    })

    const result = await compileFile(path.join(rootDir, 'src/pages/index.vue'), {
      rootDir,
      alias: { '~/': './src/' },
    })

    expect(result.html).toContain('<h1>Node Self Import</h1>')
    expect(result.npmImports).toEqual(['@vue-static-template/core/reactivity'])
    const composableScripts = result.scripts.filter((s) =>
      s.fileName.startsWith('assets/js/composables/'),
    )
    expect(composableScripts.map((s) => s.fileName)).toEqual(['assets/js/composables/use-tip.js'])
    expect(result.scripts.some((s) => s.fileName === 'assets/js/utils/fmt.js')).toBe(true)
  })

  it('resolves conditional exports, nested wildcards, array fallbacks, #imports, extensionAlias, and excludes .d.ts and node_modules JS', () => {
    const rootDir = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/resolver-matrix',
          type: 'module',
          exports: {
            '.': {
              types: './src/index.d.ts',
              import: './src/index.ts',
              default: './src/fallback.js',
            },
            './nested/*/entry': {
              browser: './src/nested/*/index.ts',
              default: './src/nested/*/fallback.ts',
            },
            './arr/*': [{ 'nonexistent-cond': './src/missing/*.ts' }, './src/arr/*.mts'],
            './types-only': './src/only.d.ts',
            './blocked/*': null,
          },
          imports: {
            '#cond': {
              development: './src/env/dev.ts',
              default: './src/env/prod.ts',
            },
            '#arr/*': [{ 'unknown-cond': './src/nope/*.ts' }, './src/utils/*.ts'],
            '#ext-pkg': 'ext-js-lib',
          },
        },
        null,
        2,
      ),
      'src/index.d.ts': 'export declare const version: string\n',
      'src/index.ts': 'export const version = "1.0.0"\n',
      'src/only.d.ts': 'export type Only = string\n',
      'src/nested/cards/index.ts': 'export const card = true\n',
      'src/arr/item.mts': 'export const item = 42\n',
      'src/env/dev.ts': 'export const mode = "dev"\n',
      'src/utils/fmt.ts': 'export const fmt = (v: string) => v\n',
      'src/utils/alt.mts': 'export const alt = 1\n',
      'src/dir/index.vue': '<template><div /></template>\n',
      'src/custom/hit.ts': 'export const hit = true\n',
      'src/special/hit.ts': 'export const special = true\n',
      'node_modules/ext-js-lib/package.json': JSON.stringify({
        name: 'ext-js-lib',
        type: 'module',
        exports: { '.': './index.js' },
      }),
      'node_modules/ext-js-lib/index.js': 'export const ext = 1\n',
      'node_modules/@demo/vue-kit/package.json': JSON.stringify({
        name: '@demo/vue-kit',
        type: 'module',
        exports: {
          './Card': './src/Card.vue',
          './Footer.vue': './src/Footer.vue',
          './utils': './src/utils.js',
        },
      }),
      'node_modules/@demo/vue-kit/src/Card.vue': '<template><article /></template>\n',
      'node_modules/@demo/vue-kit/src/Footer.vue': '<template><footer /></template>\n',
      'node_modules/@demo/vue-kit/src/utils.js': 'export const util = 1\n',
      'src/pages/index.vue': '<template><main /></template>\n',
    })

    const importer = path.join(rootDir, 'src/pages/index.vue')
    const resolver = createNodeResolver({
      rootDir,
      alias: {
        '@/': './src/',
        '@/special/': './src/special/',
        '~custom': './src/custom',
      },
    })

    expect(resolver.resolveImport('@acme/resolver-matrix', importer)).toBe(
      path.join(rootDir, 'src/index.ts'),
    )
    expect(resolver.resolveImport('@acme/resolver-matrix/nested/cards/entry', importer)).toBe(
      path.join(rootDir, 'src/nested/cards/index.ts'),
    )
    expect(resolver.resolveImport('@acme/resolver-matrix/arr/item', importer)).toBe(
      path.join(rootDir, 'src/arr/item.mts'),
    )
    expect(resolver.resolveImport('@acme/resolver-matrix/types-only', importer)).toBeNull()
    expect(resolver.resolveImport('@acme/resolver-matrix/blocked/secret', importer)).toBeNull()

    expect(resolver.resolveImport('#cond', importer)).toBe(path.join(rootDir, 'src/env/dev.ts'))
    expect(resolver.resolveImport('#arr/fmt', importer)).toBe(
      path.join(rootDir, 'src/utils/fmt.ts'),
    )
    expect(resolver.resolveImport('#ext-pkg', importer)).toBeNull()

    expect(resolver.resolveImport('../utils/fmt.js', importer)).toBe(
      path.join(rootDir, 'src/utils/fmt.ts'),
    )
    expect(resolver.resolveImport('../utils/alt.js', importer)).toBe(
      path.join(rootDir, 'src/utils/alt.mts'),
    )
    expect(resolver.resolveImport('../utils/alt.mjs', importer)).toBe(
      path.join(rootDir, 'src/utils/alt.mts'),
    )
    expect(resolver.resolveImport('../dir', importer)).toBe(path.join(rootDir, 'src/dir/index.vue'))

    expect(resolver.resolveImport('@/special/hit', importer)).toBe(
      path.join(rootDir, 'src/special/hit.ts'),
    )
    expect(resolver.resolveImport('~custom/hit', importer)).toBe(
      path.join(rootDir, 'src/custom/hit.ts'),
    )
    expect(resolver.resolveImport('/src/index', importer)).toBe(path.join(rootDir, 'src/index.ts'))

    expect(resolver.resolveImport('@demo/vue-kit/Footer.vue', importer)).toBe(
      path.join(rootDir, 'node_modules/@demo/vue-kit/src/Footer.vue'),
    )
    expect(resolver.resolveImport('@demo/vue-kit/Card', importer)).toBe(
      path.join(rootDir, 'node_modules/@demo/vue-kit/src/Card.vue'),
    )
    expect(resolver.resolveImport('@demo/vue-kit/utils', importer)).toBeNull()
    expect(resolver.resolveImport('ext-js-lib', importer)).toBeNull()

    // Explicit `@` alias must override default `@/` -> `<root>/src/` fallback
    const overridden = createNodeResolver({ rootDir, alias: { '@': './src/custom' } })
    expect(overridden.resolveImport('@/hit', importer)).toBe(
      path.join(rootDir, 'src/custom/hit.ts'),
    )
    expect(overridden.resolveImport('@/index', importer)).toBeNull()
  })

  it('does not fall back missing relative imports in static .ts data to rootDir and resolves transitive .vue deps across pnpm symlinks', async () => {
    const rootDir = createTempProject({
      'package.json': JSON.stringify({ name: 'root-guard-demo', type: 'module' }),
      'shared.js': 'export const leaked = "from-root"\n',
      'src/data/info.ts': `import { leaked } from './shared.js'\nexport const value = leaked\n`,
      'src/pages/bad.vue': `<script setup lang="ts">
import { value } from '../data/info'
</script>
<template><p>{{ value }}</p></template>
`,
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/icons/package.json': JSON.stringify({
        name: '@demo/icons',
        type: 'module',
        exports: { './Star.vue': './Star.vue' },
      }),
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/icons/Star.vue': `<template><i class="icon-star">*</i></template>\n`,
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/package.json': JSON.stringify({
        name: '@demo/ui',
        type: 'module',
        exports: { './Card.vue': './Card.vue' },
      }),
      'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui/Card.vue': `<script setup lang="ts">
import Star from '@demo/icons/Star.vue'
</script>
<template><div class="pnpm-card"><Star /></div></template>
`,
      'src/pages/pnpm.vue': `<script setup lang="ts">
import Card from '@demo/ui/Card.vue'
</script>
<template><main><Card /></main></template>
`,
    })

    const linkType = process.platform === 'win32' ? 'junction' : 'dir'
    fs.mkdirSync(path.join(rootDir, 'node_modules/@demo'), { recursive: true })
    fs.symlinkSync(
      path.join(rootDir, 'node_modules/.pnpm/@demo+ui@1.0.0/node_modules/@demo/ui'),
      path.join(rootDir, 'node_modules/@demo/ui'),
      linkType,
    )

    // Missing relative import './shared.js' in src/data/info.ts must fail instead of loading rootDir/shared.js
    await expect(compileFile('src/pages/bad.vue', { rootDir })).rejects.toThrow()

    // Symlinked pnpm .vue package must resolve its non-hoisted transitive .vue dep '@demo/icons/Star.vue'
    const res = await compileFile('src/pages/pnpm.vue', { rootDir })
    expect(res.html).toContain('<div class="pnpm-card">')
    expect(res.html).toContain('<i class="icon-star">*</i>')
  })

  it('does not rewrite bare vue imports in local .ts composables to core reactivity', async () => {
    const rootDir = createTempProject({
      'package.json': JSON.stringify({ name: 'no-vue-hijack', type: 'module' }),
      'src/composables/useExternalVue.ts': `import { ref } from 'vue'
export function useExternalVue() {
  return { count: ref(0) }
}
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { useExternalVue } from '../composables/useExternalVue'

const { count } = useExternalVue()
</script>
<template><p>{{ count }}</p></template>
`,
    })

    const res = await compileFile('src/pages/index.vue', { rootDir })
    const composable = res.scripts.find(
      (s) => s.fileName === 'assets/js/composables/use-external-vue.js',
    )
    expect(composable?.code).toMatch(/from ['"]vue['"]/)
    expect(composable?.code).not.toContain('@vue-static-template/core/reactivity')
    expect(res.npmImports).toContain('vue')
  })
})
