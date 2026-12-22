import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, compileSource, createCompiler, createNodeResolver } from '../src/index.js'

const tempDirs: string[] = []

function makeProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-utils-'))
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
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node utils bundling & static child warnings', () => {
  it('emits external runtime .ts helpers into assets/js/utils/*.js with modulepreload and zero reactivity runtime', async () => {
    const rootDir = makeProject({
      'src/utils/range.ts': `export function clamp(n: number): number { return Math.min(100, Math.max(0, n)) }`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import { clamp } from '../utils/range'
const val = ref(50)
function setHigh() { val.value = clamp(200) }
</script>
<template><button @click="setHigh">{{ val }}</button></template>`,
    })

    const res = await compileFile('src/pages/index.vue', { rootDir, template: true })
    expect(res.files['assets/js/utils/range.js']).toContain('export function clamp')
    expect(res.files['assets/js/pages/index.js']).toContain('../utils/range.js')
    expect(res.files['assets/js/pages/index.js']).not.toContain('const clamp = undefined')
    expect(res.npmImports).toEqual([])
    expect(res.html).toContain('<link rel="modulepreload" href="./assets/js/utils/range.js"')
  })

  it('syncs reactive props to static-authored child and still forwards STATIC_CHILD_DYNAMIC_PROP when ignored', async () => {
    const rootDir = makeProject({
      'src/components/StaticMeter.vue': `<script setup lang="ts">
const { pct = 0 } = defineProps<{ pct?: number }>()
</script>
<template><meter :value="pct" max="100"></meter></template>`,
      'src/components/IgnoredMeter.vue': `<script setup lang="ts">
const { pct = 0, enabled = false } = defineProps<{ pct?: number; enabled?: boolean }>()
</script>
<template><div><meter v-if="enabled" :value="pct" max="100"></meter><span>off</span></div></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import StaticMeter from '../components/StaticMeter.vue'
const pct = ref(65)
</script>
<template><StaticMeter :pct="pct" /></template>`,
      'src/pages/ignored.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import IgnoredMeter from '../components/IgnoredMeter.vue'
const pct = ref(65)
</script>
<template><IgnoredMeter :pct="pct" :enabled="false" /></template>`,
    })

    const res = await compileFile('src/pages/index.vue', { rootDir })
    expect(res.body).toContain('value="65"')
    expect(res.warnings).toBeUndefined()
    expect(res.files['assets/js/components/static-meter.js']).toContain('update(__next)')

    const ignored = await compileFile('src/pages/ignored.vue', { rootDir })
    expect(ignored.warnings).toHaveLength(1)
    expect(ignored.warnings![0]!.code).toBe('STATIC_CHILD_DYNAMIC_PROP')
  })

  it('resolves ?raw and static assets inside .ts static data modules and supports custom resolveAssetUrl', async () => {
    const rootDir = makeProject({
      'src/components/Btn.vue': `<template><button>Go</button></template>`,
      'src/data/demo.ts': `import btnSource from '../components/Btn.vue?raw'
import iconUrl from '../assets/icon.svg'
export const demo = { btnSource, iconUrl }`,
      'src/assets/icon.svg': `<svg><rect width="4" height="4"/></svg>`,
      'src/pages/index.vue': `<script setup lang="ts">
import { demo } from '../data/demo'
</script>
<template><article><img :src="demo.iconUrl" alt="ic" /><pre>{{ demo.btnSource }}</pre></article></template>`,
    })

    const resolver = createNodeResolver({
      rootDir,
      resolveAssetUrl: (fp) => `https://cdn.example.com/${path.basename(fp)}`,
    })
    const compiler = createCompiler({ rootDir, resolver })
    const res1 = await compiler.compile('src/pages/index.vue')
    const res2 = await compiler.compile('src/pages/index.vue')

    expect(res1.body).toContain('src="https://cdn.example.com/icon.svg"')
    expect(res1.body).toContain('&lt;template&gt;&lt;button&gt;Go&lt;/button&gt;&lt;/template&gt;')
    expect(res2.body).toBe(res1.body)
    compiler.clearCache()
  })

  it('imports shared @vue-static-template/core/dom for keyed v-for and honors resolveImport', async () => {
    const source = `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
const count = ref(2)
function inc() { count.value++ }
</script>
<template><ul><li v-for="i in count" :key="i">{{ i }}</li></ul><button @click="inc">+</button></template>`

    const bare = await compileSource(source)
    const bareJs = bare.scripts[0]?.code
    expect(bare.npmImports).toEqual(['@vue-static-template/core/dom'])
    expect(bareJs).toContain("from '@vue-static-template/core/dom'")
    expect(bareJs).not.toContain('function __reconcileKeyed')

    const rewritten = await compileSource(source, {
      resolveImport: (spec) => `https://esm.sh/${spec}`,
    })
    expect(rewritten.scripts[0]?.code).toContain(
      "from 'https://esm.sh/@vue-static-template/core/dom'",
    )
  })
})
