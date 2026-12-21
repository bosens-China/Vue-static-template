import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import { vueStatic } from '../../src/index.js'
import { createTempTracker, listFilesRecursive } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
const runBuild = (config: Parameters<typeof build>[0]) =>
  build({ configFile: false, logLevel: 'silent', ...config })

afterEach(cleanup)

async function measureScenario(pageSource: string): Promise<{
  jsFiles: string[]
  vendorReactivityBytes: number
  vendorReactivityGzip: number
}> {
  const root = createTempProject({
    'index.html': `<!doctype html>
<html lang="zh-CN"><head><title>Size Bench</title></head><body></body></html>
`,
    'src/pages/index.vue': pageSource,
  })
  await runBuild({
    root,
    plugins: [vueStatic({ navigation: false })],
  })
  const distDir = path.join(root, 'dist')
  const files = listFilesRecursive(distDir)
  const jsFiles = files.filter((f) => f.endsWith('.js'))
  const reactivityFile = jsFiles.find((f) => /^assets\/js\/vendor\/reactivity-.*\.js$/.test(f))
  if (!reactivityFile) {
    return { jsFiles, vendorReactivityBytes: 0, vendorReactivityGzip: 0 }
  }
  const buf = fs.readFileSync(path.join(distDir, reactivityFile))
  return {
    jsFiles,
    vendorReactivityBytes: buf.byteLength,
    vendorReactivityGzip: zlib.gzipSync(buf).byteLength,
  }
}

describe('reactivity runtime gzip size benchmarks across scenarios', () => {
  it('enforces 0 B JS for static, 0 B shared runtime for erased counter, and bounded gzip ceilings', async () => {
    const staticPage = await measureScenario(`
<template><main><h1>Hello Static</h1></main></template>
`)
    expect(staticPage.jsFiles).toEqual([])
    expect(staticPage.vendorReactivityGzip).toBe(0)

    const erasedCounter = await measureScenario(`
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>
`)
    expect(erasedCounter.jsFiles.some((f) => f.startsWith('assets/js/pages/'))).toBe(true)
    expect(erasedCounter.vendorReactivityGzip).toBe(0)

    const shallowOnly = await measureScenario(`
<script setup lang="ts">
import { shallowRef } from 'vite-plugin-vue-static'
const items = shallowRef<string[]>(['a'])
function replace() { items.value = [...items.value, 'b'] }
</script>
<template><button @click="replace">{{ items.length }}</button></template>
`)
    expect(shallowOnly.vendorReactivityGzip).toBeGreaterThan(0)
    expect(shallowOnly.vendorReactivityGzip).toBeLessThan(2048)

    const deepObject = await measureScenario(`
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const state = ref({ user: { count: 0 } })
function inc() { state.value.user.count++ }
</script>
<template><button @click="inc">{{ state.user.count }}</button></template>
`)
    expect(deepObject.vendorReactivityGzip).toBeGreaterThan(0)
    expect(deepObject.vendorReactivityGzip).toBeLessThan(3072)

    const fullReactivity = await measureScenario(`
<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch, watchEffect } from 'vite-plugin-vue-static'
const state = ref({ count: 0, nested: { label: 'a' } })
const list = shallowRef<number[]>([1])
const doubled = computed(() => state.value.count * 2)
watch(state, () => {}, { deep: true })
watchEffect(() => { list.value.length })
async function inc() {
  state.value.count++
  list.value = [...list.value, state.value.count]
  await nextTick()
}
</script>
<template><button @click="inc">{{ doubled }} / {{ list.length }}</button></template>
`)
    expect(fullReactivity.vendorReactivityGzip).toBeGreaterThan(0)
    expect(fullReactivity.vendorReactivityGzip).toBeLessThan(3686)
  })
})
