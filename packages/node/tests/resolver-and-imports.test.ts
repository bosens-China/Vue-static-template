import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  compileFile,
  compileSource,
  computed,
  createNodeResolver,
  definePageMeta,
  ref,
  useId,
  useTemplateRef,
} from '../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-res-')))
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

describe('@vue-static-template/node resolver (.ts/.mts/node_modules) and ESM rewriting', () => {
  it('loads native .ts and .mts static data modules including chained relative, aliased, and JSON imports', async () => {
    const rootDir = createFixture({
      'src/data/meta.json': JSON.stringify({ org: 'Vue Static Labs' }),
      'src/data/shared.mts': `export interface Tag {
  id: number
  label: string
}

export const baseTag: Tag = { id: 1, label: 'TS-Native' }
`,
      'src/data/helper.ts': `import { baseTag, type Tag } from './shared.mjs'
import meta from './meta.json'

export function formatLabel(name: string): string {
  const tag: Tag = baseTag
  return \`\${meta.org}:\${tag.label}:\${name}\`
}
`,
      'src/data/catalog.ts': `import { formatLabel } from './helper'
import { baseTag } from '@/data/shared'

export const heading = formatLabel('Catalog')
export const tagId = baseTag.id
export const dirName = import.meta.dirname
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { heading, tagId, dirName } from '@/data/catalog'
</script>
<template>
  <section>
    <h1>{{ heading }}</h1>
    <span>#{{ tagId }}</span>
    <small>{{ dirName }}</small>
  </section>
</template>
`,
    })

    const result = await compileFile('src/pages/index.vue', { rootDir })

    expect(result.html).toContain('<h1>Vue Static Labs:TS-Native:Catalog</h1>')
    expect(result.html).toContain('<span>#1</span>')
    expect(result.html).toContain(path.join(rootDir, 'src/data'))
  })

  it('resolves source .vue components from node_modules and refuses executing .vue as static data', async () => {
    const rootDir = createFixture({
      'package.json': JSON.stringify({ name: 'email-demo', type: 'module' }),
      'node_modules/@demo/mail-ui/package.json': JSON.stringify({
        name: '@demo/mail-ui',
        type: 'module',
        exports: { './Footer.vue': './Footer.vue' },
      }),
      'node_modules/@demo/mail-ui/Footer.vue': `<script setup lang="ts">
const { company = 'Acme' } = defineProps<{ company?: string }>()
</script>
<template>
  <footer class="mail-footer">© {{ company }}</footer>
</template>
<style scoped>
.mail-footer { color: #64748b; }
</style>
`,
      'src/notice.vue': `<script setup lang="ts">
import MailFooter from '@demo/mail-ui/Footer.vue'
</script>
<template>
  <section><p>账单通知</p><MailFooter company="Vue Static" /></section>
</template>
`,
    })

    const resolver = createNodeResolver({ rootDir })
    const resolved = resolver.resolveImport(
      '@demo/mail-ui/Footer.vue',
      path.join(rootDir, 'src/notice.vue'),
    )
    expect(resolved).toBe(path.join(rootDir, 'node_modules/@demo/mail-ui/Footer.vue'))

    await expect(resolver.loadStaticData(path.join(rootDir, 'src/notice.vue'))).rejects.toThrow(
      /Refusing to execute \.vue/,
    )

    const doc = await compileFile('src/notice.vue', {
      rootDir,
      template: true,
      title: '账单通知',
      inlineCss: false,
    })

    expect(doc.html).toContain('<title>账单通知</title>')
    expect(doc.html).toContain('© Vue Static')
    expect(doc.html).not.toContain('<style>')
    expect(doc.html).toContain('<link rel="stylesheet" href="./assets/css/components/footer.css"')
    expect(doc.css).toContain('.mail-footer')
  })

  it('rewrites vendor imports back to bare ESM specifiers, supports resolveImport, and emits modulepreload links', async () => {
    const rootDir = createFixture({
      'src/components/StepBadge.vue': `<script setup lang="ts">
import { clamp } from 'lodash-es'

const value = ref(1)
function bump() {
  value.value = clamp(value.value + 1, 0, 10)
}
</script>
<template>
  <button type="button" @click="bump">{{ value }}</button>
</template>
`,
      'src/components/CounterBox.vue': `<script setup lang="ts">
import StepBadge from './StepBadge.vue'
import { debounce } from 'lodash-es'

const count = ref(0)
const inc = debounce(() => {
  count.value++
}, 10)
</script>
<template>
  <div class="box">
    <button type="button" @click="inc">{{ count }}</button>
    <StepBadge />
  </div>
</template>
`,
      'src/pages/demo.vue': `<script setup lang="ts">
import CounterBox from '../components/CounterBox.vue'
</script>
<template>
  <main><CounterBox /></main>
</template>
`,
    })

    const bare = await compileFile('src/pages/demo.vue', {
      rootDir,
      template: true,
      pagePrefix: 'demo',
    })

    expect(bare.npmImports).toEqual(['lodash-es'])
    const counterJs = bare.files['assets/js/components/counter-box.js']
    const badgeJs = bare.files['assets/js/components/step-badge.js']
    expect(counterJs).toContain("from 'lodash-es'")
    expect(counterJs).not.toContain('../vendor/lodash-es.js')
    expect(badgeJs).toContain("from 'lodash-es'")
    expect(badgeJs).not.toContain('../vendor/lodash-es.js')

    expect(bare.html).toContain(
      '<link rel="modulepreload" href="./assets/js/components/counter-box.js" />',
    )
    expect(bare.html).toContain(
      '<link rel="modulepreload" href="./assets/js/components/step-badge.js" />',
    )
    expect(bare.html).toContain('<script type="module" src="./assets/js/pages/demo.js"></script>')

    const cdn = await compileFile('src/pages/demo.vue', {
      rootDir,
      template: true,
      resolveImport: (pkg) => `https://esm.sh/${pkg}`,
    })

    expect(cdn.files['assets/js/components/counter-box.js']).toContain(
      "from 'https://esm.sh/lodash-es'",
    )
    expect(cdn.files['assets/js/components/step-badge.js']).toContain(
      "from 'https://esm.sh/lodash-es'",
    )
  })

  it('resolves pure ESM packages (exports.import only) alongside local .ts imports and guards import.meta prototype keys', async () => {
    const rootDir = createFixture({
      'package.json': JSON.stringify({ name: 'esm-pkg-test', type: 'module' }),
      'node_modules/esm-only-pkg/package.json': JSON.stringify({
        name: 'esm-only-pkg',
        type: 'module',
        exports: {
          '.': { import: './index.js' },
          './nested': { node: { import: './nested.mjs' }, default: './fallback.mjs' },
        },
      }),
      'node_modules/esm-only-pkg/index.js': `export function shout(text) { return text.toUpperCase() + '!' }\n`,
      'node_modules/esm-only-pkg/nested.mjs': `export const origin = 'node-import'\n`,
      'src/data/local-helper.ts': `export function prefix(label: string): string { return \`[Local] \${label}\` }\n`,
      'src/data/combined.ts': `import { shout } from 'esm-only-pkg'
import { origin } from 'esm-only-pkg/nested'
import { prefix } from './local-helper'

const hasProtoToString = typeof (import.meta as unknown as { toString?: unknown }).toString
export const message = prefix(shout('esm works'))
export const resolvedVia = origin
export const protoKind = hasProtoToString
`,
      'src/pages/esm.vue': `<script setup lang="ts">
import { message, resolvedVia, protoKind } from '@/data/combined'
</script>
<template>
  <article>
    <h1>{{ message }}</h1>
    <p>{{ resolvedVia }}</p>
    <span>{{ protoKind }}</span>
  </article>
</template>
`,
    })

    const result = await compileFile('src/pages/esm.vue', { rootDir })

    expect(result.html).toContain('<h1>[Local] ESM WORKS!</h1>')
    expect(result.html).toContain('<p>node-import</p>')
    expect(result.html).toContain('<span>undefined</span>')
  })

  it('rewrites side-effect and multi-line bare imports accurately using AST spans', async () => {
    const rootDir = createFixture({
      'src/pages/polyfill.vue': `<script setup lang="ts">
import 'some-polyfill'
import {
  clamp,
  debounce,
} from 'lodash-es'

const count = ref(1)
const bump = debounce(() => {
  count.value = clamp(count.value + 1, 0, 10)
}, 10)
</script>
<template>
  <button type="button" @click="bump">{{ count }}</button>
</template>
`,
    })

    const bare = await compileFile('src/pages/polyfill.vue', {
      rootDir,
      template: true,
      pagePrefix: 'polyfill',
    })

    expect(bare.npmImports).toEqual(['some-polyfill', 'lodash-es'])
    const pageJs = bare.files['assets/js/pages/polyfill.js']
    expect(pageJs).toContain("import 'some-polyfill'")
    expect(pageJs).toContain("from 'lodash-es'")
    expect(pageJs).not.toContain('../vendor/some-polyfill.js')
    expect(pageJs).not.toContain('../vendor/lodash-es.js')

    const cdn = await compileFile('src/pages/polyfill.vue', {
      rootDir,
      template: true,
      pagePrefix: 'polyfill',
      resolveImport: (pkg) => `https://cdn.example.com/${pkg}`,
    })

    const cdnJs = cdn.files['assets/js/pages/polyfill.js']
    expect(cdnJs).toContain("import 'https://cdn.example.com/some-polyfill'")
    expect(cdnJs).toContain("from 'https://cdn.example.com/lodash-es'")
  })

  it('erases explicit framework macro imports, preserves mixed runtime imports, and guards runtime stub calls', async () => {
    const rootDir = createFixture({})
    const pureMacroRes = await compileSource(
      `<script setup lang="ts">
import { ref, computed, useId, definePageMeta } from '@vue-static-template/node'

definePageMeta({ title: 'Explicit Node Imports' })
const labelId = useId()
const count = ref(1)
const doubled = computed(() => count.value * 2)
function inc() {
  count.value++
}
</script>
<template>
  <button :id="labelId" type="button" @click="inc">{{ count }} / {{ doubled }}</button>
</template>
`,
      { rootDir, template: true, pagePrefix: 'macro' },
    )

    expect(pureMacroRes.meta).toEqual({ title: 'Explicit Node Imports' })
    expect(pureMacroRes.npmImports).toEqual([])
    const macroJs = pureMacroRes.files['assets/js/pages/macro.js'] ?? ''
    expect(macroJs).not.toContain('@vue-static-template/node')
    expect(macroJs).not.toMatch(/^\s*import\s+/m)

    const mixedRes = await compileSource(
      `<script setup lang="ts">
import { compileSfcBrowser, ref } from '@vue-static-template/core/browser'

const out = ref('')
async function run() {
  const res = await compileSfcBrowser('<template><p>ok</p></template>')
  out.value = res.html
}
</script>
<template>
  <button type="button" @click="run">{{ out }}</button>
</template>
`,
      { rootDir, template: true, pagePrefix: 'mixed' },
    )

    expect(mixedRes.npmImports).toEqual(['@vue-static-template/core/browser'])
    const mixedJs = mixedRes.files['assets/js/pages/mixed.js'] ?? ''
    expect(mixedJs).toContain(
      "import { compileSfcBrowser } from '@vue-static-template/core/browser'",
    )
    expect(mixedJs).not.toMatch(/import\s*\{[^}]*\bref\b/)

    expect(() => ref(0)).toThrow(/compile-time primitive\/macro/)
    expect(() => computed(() => 1)).toThrow(/compile-time primitive\/macro/)
    expect(() => useTemplateRef('el')).toThrow(/compile-time primitive\/macro/)
    expect(() => useId()).toThrow(/compile-time primitive\/macro/)
    expect(() => definePageMeta({ title: 'x' })).toThrow(/compile-time primitive\/macro/)
  })
})
