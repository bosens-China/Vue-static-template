import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import {
  compileSfc,
  nodeRuntime,
  scanModuleMetadata,
  VueStaticCompileError,
  type CompilerRuntime,
} from '../../src/index.js'
import { applyFormatOption, formatCode } from '../../src/format.js'
import { browserRuntime } from '../../src/runtime/browser.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

describe('Wave 2 core optimizations', () => {
  it('parses generic arrow functions in <script setup lang="ts"> in a single ts pass', async () => {
    const parseSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.parseScriptAst(code, enableJsx),
    )
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      parseScriptAst: parseSpy,
    }

    const sfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref<number>(0)
const identity = <T>(value: T): T => value
function bump(): void {
  count.value = identity<number>(count.value + 1)
}
</script>
<template><button type="button" @click="bump">{{ count }}</button></template>
`
    const res = await compileSfc(sfc, 'GenericArrow.vue', { runtime, format: false })
    expect(res.hasInteraction).toBe(true)
    expect(res.js).toContain('identity')
    const scriptCalls = parseSpy.mock.calls.filter(([code]) => code.includes('const identity'))
    expect(scriptCalls).toHaveLength(1)
    expect(scriptCalls[0]![1]).toBe(false)
  })

  it('still reports exact NO_JSX code, message, line, and column when JSX appears in <script setup lang="ts">', async () => {
    const sfc = `<script setup lang="ts">
const x = 1
const el = <div>hi</div>
</script>
<template><p>ok</p></template>`

    let caught: unknown
    try {
      await compileSfc(sfc, 'BadJsx.vue', { format: false })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = (caught as VueStaticCompileError).diagnostic
    expect(diag.code).toBe('NO_JSX')
    expect(diag.message).toBe('JSX/TSX is not supported. Write markup inside `<template>`.')
    expect(diag.file).toBe('BadJsx.vue')
    expect(diag.line).toBe(3)
    expect(diag.column).toBe(12)
  })

  it('caches built-in runtime formatCode while leaving custom format callbacks uncached', async () => {
    const formatSpy = vi.fn((code: string, parser: 'html' | 'css' | 'js') =>
      nodeRuntime.formatCode(code, parser),
    )
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      formatCode: formatSpy,
    }

    const css = '.a{color:red}'
    const first = await formatCode(css, 'css', runtime)
    const second = await formatCode(css, 'css', runtime)
    expect(first).toBe(second)
    expect(formatSpy).toHaveBeenCalledTimes(1)

    // Different parser key does not collide
    await formatCode(css, 'js', runtime)
    expect(formatSpy).toHaveBeenCalledTimes(2)

    // Custom function formatter is never cached
    let calls = 0
    const customFormatter = (code: string) => `${++calls}:${code}`
    expect(await applyFormatOption(css, 'css', customFormatter, runtime)).toBe(`1:${css}`)
    expect(await applyFormatOption(css, 'css', customFormatter, runtime)).toBe(`2:${css}`)
  })

  it('omits export type * and export type {} while keeping mixed export { type A, b } across runtimes', () => {
    const code = [
      "export type { T } from './t.js';",
      "export type * from './all-type.js';",
      "export { type OnlyT } from './only-t.js';",
      "export { type MixT, val } from './mix.js';",
      "export * from './all.js';",
    ].join('\n')

    for (const runtime of [nodeRuntime, browserRuntime]) {
      const meta = scanModuleMetadata(code, runtime)
      expect(meta.hasError).toBe(false)
      expect(meta.sources.map((s) => s.value)).toEqual(['./mix.js', './all.js'])
    }
  })

  it('annotates pure reactivity factories with @__NO_SIDE_EFFECTS__ and excludes side-effectful APIs', () => {
    const reactivitySrc = fs.readFileSync(
      path.resolve(__dirname, '../../src/runtime/reactivity.ts'),
      'utf-8',
    )
    for (const fn of ['isRef', 'unref', 'toValue', 'ref', 'computed']) {
      expect(reactivitySrc).toMatch(
        new RegExp(`/\\* @__NO_SIDE_EFFECTS__ \\*/\\r?\\nexport function ${fn}\\b`),
      )
    }
    for (const fn of ['effect', 'watchEffect', 'watch']) {
      expect(reactivitySrc).not.toMatch(
        new RegExp(`/\\* @__NO_SIDE_EFFECTS__ \\*/\\r?\\nexport function ${fn}\\b`),
      )
    }
  })
})
