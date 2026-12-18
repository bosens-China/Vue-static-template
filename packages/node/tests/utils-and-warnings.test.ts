import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile } from '../src/index.js'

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
})
