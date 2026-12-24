import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { build, createLogger } from 'vite'
import { checkSite, inspectSite, vueStatic, type BuildTimingsSummary } from '../../src/index.js'
import type { VueStaticPluginOptions } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, createTempDir, cleanup } = createTempTracker()
const cliBin = path.resolve(import.meta.dirname, '../../dist/cli.js')
const pluginEntry = path.resolve(import.meta.dirname, '../../dist/index.js')

const BUILD_PHASES = [
  'scanPages',
  'compileRoutes',
  'postProcessScripts',
  'bundleCss',
  'emitHtmlAndAssets',
  'reportsAndAudits',
]

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

function createSite(): string {
  return createTempProject({
    'package.json': JSON.stringify({ name: 'timings-demo', type: 'module' }),
    'vite.config.ts': `import { vueStatic } from ${JSON.stringify(pluginEntry)}\nexport default { plugins: [vueStatic()] }\n`,
    'src/components/Counter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script>
<template><button @click="inc">{{ n }}</button></template>
<style scoped>
button { color: red; }
</style>`,
    'src/pages/index.vue': `<script setup lang="ts">
import Counter from '../components/Counter.vue'
</script>
<template><main><Counter /><a href="./about.html">About</a></main></template>`,
    'src/pages/about.vue': `<template><main><a href="./index.html">Home</a></main></template>`,
  })
}

async function buildSite(pluginOptions?: VueStaticPluginOptions): Promise<string[]> {
  const root = createSite()
  const infos: string[] = []
  const logger = createLogger('info')
  logger.info = (msg) => {
    infos.push(msg)
  }
  await build({
    root,
    configFile: false,
    customLogger: logger,
    build: { outDir: createTempDir('vue-static-timings-dist-'), emptyOutDir: true },
    plugins: [vueStatic(pluginOptions)],
  })
  return infos
}

function timingsBlock(infos: string[]): string | undefined {
  return infos.find((msg) => msg.includes('[vue-static] build timings'))
}

function phaseNames(summary: BuildTimingsSummary | undefined): string[] {
  return (summary?.phases ?? []).map((item) => item.phase)
}

describe('vite build timings', () => {
  it('prints a phase breakdown with vueStatic({ timings: true })', async () => {
    const block = timingsBlock(await buildSite({ timings: true }))
    expect(block).toBeDefined()
    for (const phase of BUILD_PHASES) expect(block).toContain(phase)
    expect(block).toMatch(/\n {2}scanPages\s+[\d.]+ ms\s+2\n/)
    expect(block).toMatch(/\n {2}compileRoutes\s+[\d.]+ ms\s+2\n/)
    expect(block).toMatch(/\n {2}total\s+[\d.]+ (?:ms|s)\n?$/)
  })

  it('stays silent by default', async () => {
    expect(timingsBlock(await buildSite())).toBeUndefined()
  })

  it.each(['1', 'true'])('is enabled by VUE_STATIC_TIMINGS=%s', async (value) => {
    vi.stubEnv('VUE_STATIC_TIMINGS', value)
    const block = timingsBlock(await buildSite())
    expect(block).toBeDefined()
    for (const phase of BUILD_PHASES) expect(block).toContain(phase)
  })

  it('ignores falsy VUE_STATIC_TIMINGS values', async () => {
    vi.stubEnv('VUE_STATIC_TIMINGS', '0')
    expect(timingsBlock(await buildSite())).toBeUndefined()
  })
})

describe('checkSite and inspectSite timings', () => {
  it('collects check --full phases only when requested', async () => {
    const root = createSite()
    const withTimings = await checkSite({ root, configFile: false, full: true, timings: true })
    expect(withTimings.ok).toBe(true)
    expect(phaseNames(withTimings.timings)).toEqual([
      'scanSources',
      'scanStructure',
      'scanPages',
      'compileRoutes',
      'checkLinks',
      'auditImages',
    ])
    const phases = withTimings.timings!.phases
    expect(phases.find((p) => p.phase === 'compileRoutes')?.count).toBe(2)
    expect(withTimings.timings!.totalMs).toBeCloseTo(
      phases.reduce((sum, p) => sum + p.durationMs, 0),
      6,
    )

    const without = await checkSite({ root, configFile: false, full: true })
    expect('timings' in without).toBe(false)
  })

  it('collects fast check phases', async () => {
    const res = await checkSite({ root: createSite(), configFile: false, timings: true })
    expect(res.mode).toBe('fast')
    expect(phaseNames(res.timings)).toEqual(['scanSources', 'scanPages'])
  })

  it('collects inspectSite phases only when requested', async () => {
    const root = createSite()
    const data = await inspectSite({ root, configFile: false, timings: true })
    expect(phaseNames(data.timings)).toEqual(['scanPages', 'compileRoutes', 'buildInspection'])
    expect(data.timings!.phases[0]!.count).toBe(2)
    const plain = await inspectSite({ root, configFile: false })
    expect('timings' in plain).toBe(false)
  })
})

describe('vue-static CLI --timings', () => {
  const run = async (args: string[]): Promise<string> => {
    expect(fs.existsSync(cliBin)).toBe(true)
    const { stdout } = await execFileAsync(process.execPath, [cliBin, ...args])
    return stdout
  }

  it('prints a check timing table in text mode and keeps default output unchanged', async () => {
    const root = createSite()
    const text = await run(['check', '--root', root, '--full', '--timings'])
    expect(text).toContain('[vue-static check:full]')
    expect(text).toContain('[vue-static] check:full timings')
    for (const phase of ['scanPages', 'compileRoutes', 'checkLinks', 'total']) {
      expect(text).toContain(phase)
    }
    const plain = await run(['check', '--root', root, '--full'])
    expect(plain).not.toContain('timings')
  })

  it('includes structured timings in check --format json only when requested', async () => {
    const root = createSite()
    const withTimings = JSON.parse(
      await run(['check', '--root', root, '--full', '--timings', '--format', 'json']),
    ) as { timings?: BuildTimingsSummary }
    expect(phaseNames(withTimings.timings)).toContain('compileRoutes')
    expect(withTimings.timings!.totalMs).toBeGreaterThan(0)
    const plain = JSON.parse(await run(['check', '--root', root, '--full', '--format', 'json']))
    expect(plain).not.toHaveProperty('timings')
  })

  it('supports inspect --timings in text and json modes', async () => {
    const root = createSite()
    const text = await run(['inspect', '--root', root, '--timings'])
    expect(text).toContain('[vue-static inspect]')
    expect(text).toContain('[vue-static] inspect timings')
    expect(text).toContain('buildInspection')
    const json = JSON.parse(await run(['inspect', '--root', root, '--timings', '--format', 'json']))
    expect(phaseNames(json.timings)).toEqual(['scanPages', 'compileRoutes', 'buildInspection'])
    const plain = JSON.parse(await run(['inspect', '--root', root, '--format', 'json']))
    expect(plain).not.toHaveProperty('timings')
  })

  it('documents --timings in --help', async () => {
    expect(await run(['--help'])).toContain('--timings')
  })
})
