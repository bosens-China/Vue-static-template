import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { inspectSite } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const execFileAsync = promisify(execFile)
const cliBin = path.resolve(import.meta.dirname, '../../dist/cli.js')
const pluginEntry = path.resolve(import.meta.dirname, '../../dist/index.js')
const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

function createInspectFixture(viteConfig?: string): string {
  const files: Record<string, string> = {
    'package.json': JSON.stringify({ name: 'tmp-inspect', type: 'module' }),
    'index.html': '<!doctype html><html><head><title>Inspect</title></head><body></body></html>',
    'src/components/ErasedCounter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>
<style scoped>button { padding: 8px; }</style>
`,
    'src/components/WatchedBox.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const val = ref(1)
watch(val, () => {})
function bump() { val.value++ }
</script>
<template><button @click="bump">{{ val }}</button></template>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import ErasedCounter from '../components/ErasedCounter.vue'
import WatchedBox from '../components/WatchedBox.vue'
</script>
<template><main><ErasedCounter /><WatchedBox /></main></template>
`,
  }
  if (viteConfig !== undefined) {
    files['vite.config.ts'] = viteConfig
  }
  return createTempProject(files)
}

describe('inspectSite() compact mode (includeCode)', () => {
  it('omits source/html/js/css and usedFiles by default while retaining actionable metrics and reasons', async () => {
    const root = createInspectFixture(
      `import { vueStatic } from ${JSON.stringify(pluginEntry)}\nexport default { plugins: [vueStatic()] }\n`,
    )
    const compact = await inspectSite({ root })
    const full = await inspectSite({ root, includeCode: true })

    expect(compact.summary).toEqual(full.summary)
    expect(compact.pages).toHaveLength(1)
    const compactPage = compact.pages[0]!
    expect(compactPage.htmlBytes).toBeGreaterThan(0)
    expect(compactPage.cssBytes).toBeGreaterThan(0)
    expect(compactPage.jsBytes).toBeGreaterThan(0)
    expect(compactPage.initialJsBytes).toBeGreaterThan(0)
    expect(compactPage.lazyJsBytes).toBe(0)
    expect(compactPage.isStatic).toBe(false)
    expect(compactPage.usesReactivityRuntime).toBe(true)
    expect(compactPage.runtimeAttributions).toHaveLength(1)
    expect('reasons' in compactPage.runtimeAttributions[0]!).toBe(false)
    expect(full.pages[0]!.runtimeAttributions[0]!.reasons).toContainEqual(
      expect.objectContaining({ code: 'REACTIVITY_API', symbol: 'watch', line: 4 }),
    )
    expect('usedFiles' in compactPage).toBe(false)
    expect(full.pages[0]!.usedFiles).toContain('src/pages/index.vue')

    for (const comp of compact.components) {
      expect('source' in comp).toBe(false)
      expect('html' in comp).toBe(false)
      expect('js' in comp).toBe(false)
      expect('css' in comp).toBe(false)
      expect(typeof comp.htmlBytes).toBe('number')
      expect(typeof comp.jsBytes).toBe('number')
      expect(typeof comp.cssBytes).toBe('number')
    }

    const watched = compact.components.find((c) => c.file === 'src/components/WatchedBox.vue')!
    expect(watched.tier).toBe('runtime')
    expect(watched.reasons[0]).toMatchObject({
      code: 'REACTIVITY_API',
      symbol: 'watch',
      line: 4,
    })

    const erased = compact.components.find((c) => c.file === 'src/components/ErasedCounter.vue')!
    expect(erased.tier).toBe('erased')
    expect(erased.erasedBindings).toEqual([{ symbol: 'count', kind: 'ref', line: 3 }])

    const fullErased = full.components.find((c) => c.file === 'src/components/ErasedCounter.vue')!
    expect(fullErased.source).toContain('const count = ref(0)')
    expect(fullErased.html).toContain('<button')
    expect(fullErased.js).toBeTruthy()
    expect(fullErased.css).toContain('padding')

    expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(full).length)
  }, 30_000)

  it('outputs compact JSON from CLI `vue-static inspect --format json`', async () => {
    expect(fs.existsSync(cliBin)).toBe(true)
    const root = createInspectFixture(
      `import { vueStatic } from ${JSON.stringify(pluginEntry)}\nexport default { plugins: [vueStatic()] }\n`,
    )
    const { stdout } = await execFileAsync(process.execPath, [
      cliBin,
      'inspect',
      '--root',
      root,
      '--format',
      'json',
    ])
    const parsed = JSON.parse(stdout) as {
      pages: Array<Record<string, unknown>>
      components: Array<Record<string, unknown>>
    }
    expect(parsed.pages).toHaveLength(1)
    expect('usedFiles' in parsed.pages[0]!).toBe(false)
    const compactAttrs = parsed.pages[0]!.runtimeAttributions as Array<Record<string, unknown>>
    expect(compactAttrs).toHaveLength(1)
    expect('reasons' in compactAttrs[0]!).toBe(false)
    for (const c of parsed.components) {
      expect('source' in c).toBe(false)
      expect('html' in c).toBe(false)
      expect('js' in c).toBe(false)
      expect('css' in c).toBe(false)
    }

    const { stdout: verboseStdout } = await execFileAsync(process.execPath, [
      cliBin,
      'inspect',
      '--root',
      root,
      '--format',
      'json',
      '--verbose',
    ])
    const verboseParsed = JSON.parse(verboseStdout) as {
      pages: Array<{ usedFiles?: string[]; runtimeAttributions: Array<{ reasons?: unknown[] }> }>
      components: Array<{ file: string; source?: string; html?: string; js?: string; css?: string }>
    }
    expect(verboseParsed.pages[0]!.usedFiles).toContain('src/pages/index.vue')
    expect(verboseParsed.pages[0]!.runtimeAttributions[0]!.reasons).toContainEqual(
      expect.objectContaining({ code: 'REACTIVITY_API', symbol: 'watch', line: 4 }),
    )
    const erased = verboseParsed.components.find(
      (c) => c.file === 'src/components/ErasedCounter.vue',
    )!
    expect(erased.source).toContain('const count = ref(0)')
    expect(erased.html).toContain('<button')
    expect(erased.js).toBeTruthy()
    expect(erased.css).toContain('padding')
  }, 30_000)
})

describe('inspectSite() MISSING_VUE_STATIC_PLUGIN enforcement', () => {
  it('throws VueStaticCompileError(MISSING_VUE_STATIC_PLUGIN) when vite.config.ts omits vueStatic()', async () => {
    const root = createInspectFixture(`export default { plugins: [] }\n`)
    let caught: unknown
    try {
      await inspectSite({ root })
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = (caught as VueStaticCompileError).diagnostic
    expect(diag.code).toBe('MISSING_VUE_STATIC_PLUGIN')
    expect(diag.file).toContain('vite.config.ts')
    expect(diag.hint).toContain('plugins: [vueStatic()]')
    expect(diag.docsUrl).toContain('/framework/api/vite-plugin.html')
  })

  it('fails CLI `vue-static inspect` when no vite config exists, and allows configFile: false / pluginOptions bypass', async () => {
    const root = createInspectFixture()
    await expect(inspectSite({ root })).rejects.toMatchObject({
      name: 'VueStaticCompileError',
      diagnostic: { code: 'MISSING_VUE_STATIC_PLUGIN' },
    })

    let failed = false
    let stderr = ''
    try {
      await execFileAsync(process.execPath, [cliBin, 'inspect', '--root', root])
    } catch (err) {
      failed = true
      stderr = (err as { stderr?: string }).stderr ?? ''
    }
    expect(failed).toBe(true)
    expect(stderr).toContain('MISSING_VUE_STATIC_PLUGIN')
    expect(stderr).toContain('plugins: [vueStatic()]')

    const bypassConfig = await inspectSite({ root, configFile: false })
    expect(bypassConfig.pages).toHaveLength(1)

    const bypassOpts = await inspectSite({ root, pluginOptions: {} })
    expect(bypassOpts.pages).toHaveLength(1)
  }, 30_000)
})
