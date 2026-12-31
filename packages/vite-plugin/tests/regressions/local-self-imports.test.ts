import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { assertValidStaticLinks, createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8')
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

describe('V041-03: workspace self-imports, custom aliases, and reactivity chunk isolation', () => {
  it('routes workspace package self-references and #imports to local modules and deduplicates with relative paths', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify(
        {
          name: '@acme/lulu-ui',
          type: 'module',
          exports: {
            './composables/*': {
              types: './src/composables/*.ts',
              import: './src/composables/*.ts',
              default: './src/composables/*.ts',
            },
            './data/*': './src/data/*.ts',
            './badge': './src/components/BadgeTag.vue',
          },
          imports: {
            '#utils/*': './src/utils/*.ts',
          },
        },
        null,
        2,
      ),
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Self Imports</title></head><body></body></html>
`,
      'src/composables/useLightTip.ts': `import { ref } from 'vite-plugin-vue-static'

export function useLightTip(initial = '') {
  const message = ref(initial)
  function show(next: string) {
    message.value = next
  }
  return { message, show }
}
`,
      'src/utils/format.ts': `export function formatTip(raw: string): string {
  return '[' + raw.toUpperCase() + ']'
}
`,
      'src/data/tags.ts': `export const TAGS = ['alpha', 'beta']
`,
      'src/components/BadgeTag.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template>
  <span class="badge">{{ label }}</span>
</template>
`,
      'src/components/CompA.vue': `<script setup lang="ts">
import { useLightTip } from '@acme/lulu-ui/composables/useLightTip'
import { formatTip } from '#utils/format'
import { TAGS } from '@acme/lulu-ui/data/tags'
import BadgeTag from '@acme/lulu-ui/badge'

const { message, show } = useLightTip('ready')
function trigger() {
  show(formatTip('saved'))
}
</script>
<template>
  <section class="comp-a">
    <BadgeTag v-for="t in TAGS" :label="t" />
    <button type="button" @click="trigger">{{ message }}</button>
  </section>
</template>
`,
      'src/components/CompB.vue': `<script setup lang="ts">
import { useLightTip } from '../composables/useLightTip'

const { message, show } = useLightTip('idle')
function ping() {
  show('pong')
}
</script>
<template>
  <button type="button" class="comp-b" @click="ping">{{ message }}</button>
</template>
`,
      'src/components/LuTable.vue': `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'

const page = ref(1)
const label = computed(() => 'Page ' + page.value)
watch(page, (val) => {
  document.documentElement.dataset.tablePage = String(val)
})
function nextPage() {
  page.value++
}
</script>
<template>
  <div class="lu-table">
    <span>{{ label }}</span>
    <button type="button" @click="nextPage">Next</button>
  </div>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import CompA from '@/components/CompA.vue'
import CompB from '@/components/CompB.vue'
import LuTable from '@/components/LuTable.vue'
</script>
<template>
  <main>
    <CompA />
    <CompB />
    <LuTable />
  </main>
</template>
`,
    })

    const dist = path.join(root, 'dist')
    await runBuild({
      root,
      resolve: { alias: { '@': path.join(root, 'src') } },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    assertValidStaticLinks(files, (rel) => read(dist, rel))

    expect(files).toContain('assets/js/composables/use-light-tip.js')
    expect(files).toContain('assets/js/utils/format.js')

    const composableFiles = files.filter((f) => f.startsWith('assets/js/composables/'))
    expect(composableFiles).toEqual(['assets/js/composables/use-light-tip.js'])

    const vendorFiles = files.filter((f) => f.startsWith('assets/js/vendor/'))
    expect(vendorFiles.some((f) => /^assets\/js\/vendor\/reactivity-[^/]+\.js$/.test(f))).toBe(true)
    expect(
      vendorFiles.every((f) => /^assets\/js\/vendor\/(?:reactivity|dom)-[^/]+\.js$/.test(f)),
    ).toBe(true)

    const compACode = read(dist, 'assets/js/components/comp-a.js')
    const compBCode = read(dist, 'assets/js/components/comp-b.js')
    const tableCode = read(dist, 'assets/js/components/lu-table.js')

    expect(compACode).toContain('../composables/use-light-tip.js')
    expect(compACode).toContain('../utils/format.js')
    expect(compBCode).toContain('../composables/use-light-tip.js')
    expect(tableCode).toContain('../vendor/reactivity-')
    expect(tableCode).not.toContain('use-light-tip')

    const html = read(dist, 'index.html')
    expect(html).toContain('<span class="badge">alpha</span>')
    expect(html).toContain('<span class="badge">beta</span>')
  })

  it('resolves custom non-@/ Vite resolve.alias for composables, runtime utils, and static data without vendor leakage', async () => {
    const root = createTempProject({
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Custom Alias</title></head><body></body></html>
`,
      'src/composables/useToast.ts': `import { ref } from 'vite-plugin-vue-static'

export function useToast() {
  const text = ref('ok')
  function setText(v: string) {
    text.value = v
  }
  return { text, setText }
}
`,
      'src/helpers/greet.ts': `export function greet(name: string): string {
  return 'Hi, ' + name
}
`,
      'src/data/items.ts': `export const ITEMS = ['One', 'Two']
`,
      'src/components/AliasA.vue': `<script setup lang="ts">
import { useToast } from '~/composables/useToast'
import { greet } from 'my-helpers/greet'
import { ITEMS } from '~/data/items'

const { text, setText } = useToast()
function run() {
  setText(greet('World'))
}
</script>
<template>
  <div>
    <ul>
      <li v-for="item in ITEMS">{{ item }}</li>
    </ul>
    <button type="button" @click="run">{{ text }}</button>
  </div>
</template>
`,
      'src/components/AliasB.vue': `<script setup lang="ts">
import { useToast } from '../composables/useToast'

const { text, setText } = useToast()
</script>
<template>
  <button type="button" @click="setText('done')">{{ text }}</button>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import AliasA from '~/components/AliasA.vue'
import AliasB from '~/components/AliasB.vue'
</script>
<template>
  <main>
    <AliasA />
    <AliasB />
  </main>
</template>
`,
    })

    const dist = path.join(root, 'dist')
    await runBuild({
      root,
      resolve: {
        alias: [
          { find: '~/', replacement: `${path.join(root, 'src')}${path.sep}` },
          { find: 'my-helpers', replacement: path.join(root, 'src/helpers') },
        ],
      },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    assertValidStaticLinks(files, (rel) => read(dist, rel))

    expect(files.filter((f) => f.startsWith('assets/js/composables/'))).toEqual([
      'assets/js/composables/use-toast.js',
    ])
    expect(files).toContain('assets/js/utils/greet.js')

    const vendorFiles = files.filter((f) => f.startsWith('assets/js/vendor/'))
    expect(vendorFiles.some((f) => /^assets\/js\/vendor\/reactivity-[^/]+\.js$/.test(f))).toBe(true)
    expect(
      vendorFiles.every((f) => /^assets\/js\/vendor\/(?:reactivity|dom)-[^/]+\.js$/.test(f)),
    ).toBe(true)

    const html = read(dist, 'index.html')
    expect(html).toContain('<li>One</li>')
    expect(html).toContain('<li>Two</li>')
  })

  it('keeps external node_modules packages in vendor/ and isolates reactivity in its own chunk', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'demo-app', type: 'module' }, null, 2),
      'node_modules/ext-tip-lib/package.json': JSON.stringify(
        {
          name: 'ext-tip-lib',
          type: 'module',
          exports: { '.': './index.js' },
        },
        null,
        2,
      ),
      'node_modules/ext-tip-lib/index.js': `import { ref } from '@vue-static-template/core/reactivity'
export function useExtTip() {
  const open = ref(false)
  return { open, toggle: () => { open.value = !open.value } }
}
`,
      'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Vendor Isolation</title></head><body></body></html>
`,
      'src/components/TipHost.vue': `<script setup lang="ts">
import { useExtTip } from 'ext-tip-lib'

const { open, toggle } = useExtTip()
</script>
<template>
  <button type="button" @click="toggle">{{ open ? 'Open' : 'Closed' }}</button>
</template>
`,
      'src/components/LuTable.vue': `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)
watch(count, (next) => {
  document.documentElement.dataset.count = String(next)
})
function inc() {
  count.value++
}
</script>
<template>
  <button type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
      'src/pages/index.vue': `<script setup lang="ts">
import TipHost from '@/components/TipHost.vue'
import LuTable from '@/components/LuTable.vue'
</script>
<template>
  <main>
    <TipHost />
    <LuTable />
  </main>
</template>
`,
    })

    const dist = path.join(root, 'dist')
    await runBuild({
      root,
      resolve: { alias: { '@': path.join(root, 'src') } },
      build: { outDir: dist, emptyOutDir: true, minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const files = listFilesRecursive(dist)
    assertValidStaticLinks(files, (rel) => read(dist, rel))

    expect(files.filter((f) => f.startsWith('assets/js/composables/'))).toEqual([])

    const reactivityChunks = files.filter((f) =>
      /^assets\/js\/vendor\/reactivity-[^/]+\.js$/.test(f),
    )
    const extChunks = files.filter((f) => /^assets\/js\/vendor\/ext-tip-lib-[^/]+\.js$/.test(f))
    expect(reactivityChunks).toHaveLength(1)
    expect(extChunks).toHaveLength(1)

    const tableCode = read(dist, 'assets/js/components/lu-table.js')
    expect(tableCode).toContain('../vendor/reactivity-')
    expect(tableCode).not.toContain('ext-tip-lib')

    const extCode = read(dist, extChunks[0]!)
    expect(extCode).toContain('./reactivity-')
  })
})
