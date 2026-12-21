import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import {
  COMPILE_TIME_ONLY_SYMBOLS,
  FRAMEWORK_MACRO_SOURCES,
  compileSfc,
  createCompilePageCache,
  extractOxcModuleMetadata,
  findCompileOnlyMacroImports,
  nodeRuntime,
  scanModuleMetadata,
  VueStaticCompileError,
  type CompilerRuntime,
  type OxcModuleRecord,
} from '../../src/index.js'
import { asInternalCompileCache } from '../../src/compiler/variants/compile-cache.js'
import { applyFormatOption, formatCode } from '../../src/format.js'
import { browserRuntime } from '../../src/runtime/browser.js'
import { parseSfc } from '../../src/sfc/parse.js'
import { resolveMacroTypes } from '../../src/sfc/type-resolve/index.js'
import * as astUtils from '../../src/utils/ast.js'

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

  it('extracts importMetas spans and string-literal dynamicImports via extractOxcModuleMetadata and scanModuleMetadata', () => {
    const code = [
      "import { ref, useId, type definePageMeta } from 'vite-plugin-vue-static';",
      "const lazyA = await import('./lazy-a.js');",
      'const lazyB = import("pkg/sub");',
      "const escaped = import('./dir\\'s/mod.js');",
      'const nonLiteral = import(dynamicName);',
      'const concatExpr = import("./a" + "./b");',
      'const tpl = import(`./tpl.js`);',
      'const { dirname, url } = import.meta;',
      "const commentIgnore = 'import.meta'; // import.meta",
      'console.log(import.meta.filename);',
    ].join('\n')

    for (const runtime of [nodeRuntime, browserRuntime]) {
      const meta = scanModuleMetadata(code, runtime)
      expect(meta.hasError).toBe(false)
      expect(meta.hasImportMeta).toBe(true)
      expect(meta.importMetas).toHaveLength(2)
      for (const span of meta.importMetas ?? []) {
        expect(code.slice(span.start, span.end)).toBe('import.meta')
      }
      expect(meta.sources.map((s) => s.value)).toEqual([
        'vite-plugin-vue-static',
        './lazy-a.js',
        'pkg/sub',
        "./dir's/mod.js",
      ])
      expect(findCompileOnlyMacroImports(meta.imports)).toEqual(['useId'])
    }

    // Pure structural OxcModuleRecord test without oxc-parser
    const raw = `const m = import('./chunk.js'); const u = import.meta.url;`
    const structural: OxcModuleRecord = {
      staticImports: [],
      staticExports: [],
      dynamicImports: [{ start: 10, end: 30, moduleRequest: { start: 17, end: 29 } }],
      importMetas: [{ start: 42, end: 53 }],
    }
    const extracted = extractOxcModuleMetadata(raw, structural)
    expect(extracted.sources).toEqual([{ value: './chunk.js', start: 17, end: 29 }])
    expect(extracted.importMetas).toEqual([{ start: 42, end: 53 }])
    expect(FRAMEWORK_MACRO_SOURCES.has('@vue-static-template/core/browser')).toBe(true)
    expect(COMPILE_TIME_ONLY_SYMBOLS.has('useTemplateRef')).toBe(true)
  })

  it('bounds InternalCompilePageCache with LRU eviction, rejects Buffer/self in definePageMeta, drops unused Ast* types, and fast-paths inline defineProps', async () => {
    // 1. Bounded LRU eviction on sfcByFile & styleByKey
    const cache = asInternalCompileCache(createCompilePageCache(2))!
    const dummySfc = parseSfc('<template><p>ok</p></template>', 'A.vue')
    const dummyAnalyzed = {} as Parameters<typeof cache.setSfc>[3]
    cache.setSfc('/a.vue', 'a', dummySfc, dummyAnalyzed)
    cache.setSfc('/b.vue', 'b', dummySfc, dummyAnalyzed)
    // Touch `/a.vue` so `/b.vue` becomes least-recently used
    expect(cache.getSfc('/a.vue')?.source).toBe('a')
    cache.setSfc('/c.vue', 'c', dummySfc, dummyAnalyzed)
    expect(cache.getSfc('/a.vue')?.source).toBe('a')
    expect(cache.getSfc('/b.vue')).toBeNull()
    expect(cache.getSfc('/c.vue')?.source).toBe('c')

    const dummyStyle = { css: '.a{}', scopedMatcher: null, slottedMatcher: null }
    cache.setStyle('/a.vue', 'data-v-a', 's1', dummyStyle)
    cache.setStyle('/b.vue', 'data-v-b', 's2', dummyStyle)
    expect(cache.getStyle('/a.vue', 'data-v-a', 's1')).toBe(dummyStyle)
    cache.setStyle('/c.vue', 'data-v-c', 's3', dummyStyle)
    expect(cache.getStyle('/a.vue', 'data-v-a', 's1')).toBe(dummyStyle)
    expect(cache.getStyle('/b.vue', 'data-v-b', 's2')).toBeNull()

    // 2. Buffer and self rejected in definePageMeta
    for (const expr of ['Buffer.from("hi").toString()', 'self.location.href']) {
      await expect(
        compileSfc(
          `<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
definePageMeta({ title: ${expr} })
</script><template><div /></template>`,
          'MetaBad.vue',
        ),
      ).rejects.toMatchObject({ diagnostic: { code: 'INVALID_PAGE_META' } })
    }

    // 3. Unused Ast* type re-exports absent at module level, while runtime helpers remain
    expect('parseScriptAst' in astUtils).toBe(true)
    const astSrc = fs.readFileSync(path.resolve(__dirname, '../../src/utils/ast.ts'), 'utf-8')
    expect(astSrc).not.toMatch(/export type Ast(?:Node|Program|Statement|Expression)\b/)

    // 4. Fast-path inline TSTypeLiteral defineProps from sfc.scriptAst without running babelParse on scriptContent
    const parsedInline = parseSfc(
      `<script setup lang="ts">
const { title = 'Hi' } = defineProps<{
  title?: string
  'aria-label'?: string
  count: number
}>()
</script><template><h1>{{ title }}</h1></template>`,
      'FastProps.vue',
    )
    // Corrupting scriptContent proves resolveMacroTypes used parsedInline.scriptAst directly without calling babelParse(scriptContent)!
    const fastOnlySfc = { ...parsedInline, scriptContent: '@@@ invalid for babelParse @@@' }
    expect(resolveMacroTypes(fastOnlySfc)).toEqual({
      propNames: ['title', 'aria-label', 'count'],
      requiredPropNames: ['count'],
      emitEvents: [],
      typeDependencies: [],
    })
  })
})
