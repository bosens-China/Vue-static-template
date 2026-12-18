import MagicString from 'magic-string'
import { describe, expect, it } from 'vitest'
import {
  assertValidGeneratedJs,
  rewriteAllEmitCalls,
  rewriteBrowserImportStatement,
  rewriteExternalImport,
  rewriteLocalImport,
  wrapNullishFallback,
} from '../../src/codegen/helpers/shared-transform.js'
import { generateComponentJs } from '../../src/codegen/js-codegen.js'
import type { ComponentRenderBindings } from '../../src/compiler/context.js'
import { compileSfc, VueStaticCompileError } from '../../src/index.js'
import { withCompilerRuntime } from '../../src/runtime/adapter.js'
import { browserRuntime } from '../../src/runtime/browser.js'
import { nodeRuntime } from '../../src/runtime/node.js'
import { analyzeScript } from '../../src/sfc/analyze-script.js'
import { parseSfc } from '../../src/sfc/parse.js'
import { parseScriptAst } from '../../src/utils/ast.js'

function parseSingleImport(code: string) {
  const { program, error } = parseScriptAst(code, false)
  expect(error).toBeNull()
  const stmt = program.body[0]
  if (!stmt || stmt.type !== 'ImportDeclaration') {
    throw new Error(`Expected ImportDeclaration, got ${stmt?.type ?? 'none'}`)
  }
  return stmt
}

function createEmptyBindings(): ComponentRenderBindings {
  return {
    elementVarBySelector: new Map(),
    rootElementSelectors: new Set(),
    textBindings: [],
    htmlBindings: [],
    attrBindings: [],
    showBindings: [],
    modelBindings: [],
    eventBindings: [],
    dynamicIfBlocks: [],
    dynamicForBlocks: [],
    childInits: [],
    needsClassHelper: false,
    needsStyleHelper: false,
  }
}

describe('P3-A: shared codegen transform helpers', () => {
  it('wraps expressions safely before nullish coalescing across Node and Browser runtimes', () => {
    const cases = [
      wrapNullishFallback("open ? title : 'Fallback'", "''"),
      wrapNullishFallback('a || b', "''"),
      wrapNullishFallback('cond && extra', '{}'),
    ]
    expect(cases[0]).toBe("(open ? title : 'Fallback') ?? ''")
    expect(cases[1]).toBe("(a || b) ?? ''")
    expect(cases[2]).toBe('(cond && extra) ?? {}')

    for (const runtime of [nodeRuntime, browserRuntime]) {
      withCompilerRuntime(runtime, () => {
        for (const expr of cases) {
          expect(parseScriptAst(`const __v = ${expr}`, false).error).toBeNull()
        }
      })
    }
  })

  it('rewrites external, framework-macro, and local browser imports consistently', () => {
    const extSrc = `import { type Options, format } from 'date-fns'`
    const extRes = rewriteExternalImport(parseSingleImport(extSrc), extSrc, '../vendor/')
    expect(extRes.npmPackage).toBe('date-fns')
    expect(extRes.code).toMatch(/^import \{ format \} from ['"]\.\.\/vendor\/date-fns\.js['"];?$/)

    const pureMacroSrc = `import { ref, computed, useId } from 'vite-plugin-vue-static'`
    const pureMacroRes = rewriteExternalImport(
      parseSingleImport(pureMacroSrc),
      pureMacroSrc,
      '../vendor/',
    )
    expect(pureMacroRes).toEqual({ code: null, npmPackage: null })

    const mixedMacroSrc = `import { ref, highlightCode } from 'vite-plugin-vue-static'`
    const mixedMacroRes = rewriteExternalImport(
      parseSingleImport(mixedMacroSrc),
      mixedMacroSrc,
      '../vendor/',
    )
    expect(mixedMacroRes).toEqual({
      code: `import { highlightCode } from '../vendor/vite-plugin-vue-static.js'`,
      npmPackage: 'vite-plugin-vue-static',
    })

    const localSrc = `import { type State, useCounter } from '../composables/counter'`
    const localCode = rewriteLocalImport(
      parseSingleImport(localSrc),
      localSrc,
      `../composables/counter's.js`,
    )
    expect(localCode).not.toBeNull()
    expect(parseScriptAst(localCode!, false).error).toBeNull()
    expect(localCode).toContain('useCounter')
    expect(localCode).toContain("counter's.js")

    const combinedSrc = `${extSrc}\n${localSrc}\nconst x = 1`
    const { program } = parseScriptAst(combinedSrc, false)
    const ms = new MagicString(combinedSrc)
    const topImports: string[] = []
    const usedNpmPackages: string[] = []
    const first = program.body[0]!
    const second = program.body[1]!
    if (first.type === 'ImportDeclaration') {
      rewriteBrowserImportStatement({
        stmt: first,
        source: combinedSrc,
        ms,
        vendorPrefix: '../vendor/',
        topImports,
        usedNpmPackages,
      })
    }
    if (second.type === 'ImportDeclaration') {
      rewriteBrowserImportStatement({
        stmt: second,
        source: combinedSrc,
        ms,
        vendorPrefix: '../vendor/',
        topImports,
        usedNpmPackages,
        localModuleTarget: '../composables/counter.js',
      })
    }
    expect(usedNpmPackages).toEqual(['date-fns'])
    expect(topImports).toHaveLength(2)
    expect(topImports[0]).toMatch(/^import \{ format \} from ['"]\.\.\/vendor\/date-fns\.js['"];?$/)
    expect(topImports[1]).toMatch(
      /^import \{ useCounter \} from ['"]\.\.\/composables\/counter\.js['"];?$/,
    )
    expect(ms.toString().trim()).toBe('const x = 1')
  })

  it('rewrites single, multi-arg, and nested emit calls via shared helper', () => {
    const src = `
function run(v: number) {
  emit('close')
  emit('update:model-value', v, emit('inner', v + 1))
  emit(dynamicEvent, v)
  other('close')
}
`.trim()
    const { program } = parseScriptAst(src, false)
    const ms = new MagicString(src)
    rewriteAllEmitCalls(program, ms, 'emit')
    const out = ms.toString()

    expect(out).toContain('onClose?.()')
    expect(out).toContain('onUpdateModelValue?.(v, onInner?.(v + 1))')
    expect(out).toContain('emit(dynamicEvent, v)')
    expect(out).toContain("other('close')")
  })

  it('keeps emit rewriting consistent across 0 B erased mode and signal mode', async () => {
    const erasedSfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const emit = defineEmits<{ (e: 'update:value', v: number): void }>()
const count = ref(0)
function bump() {
  count.value++
  emit('update:value', count.value)
}
</script>
<template><button @click="bump">{{ count }}</button></template>
`
    const signalSfc = `
<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const emit = defineEmits<{ (e: 'update:value', v: number): void }>()
const count = ref(0)
watch(count, (v) => emit('update:value', v))
function bump() {
  count.value++
}
</script>
<template><button @click="bump">{{ count }}</button></template>
`
    const erased = await compileSfc(erasedSfc, 'ErasedCounter.vue')
    const signal = await compileSfc(signalSfc, 'SignalCounter.vue')
    expect(erased.js).toContain('onUpdateValue?.(count)')
    expect(signal.js).toContain('onUpdateValue?.(v)')
  })
})

describe('P3-A: generated JS syntax self-check guard', () => {
  it('throws CODEGEN_SYNTAX_ERROR with file/location in both Node and Browser runtimes', () => {
    const malformed = `const a = 1\nconst broken = (x || y) ?? `

    for (const runtime of [nodeRuntime, browserRuntime]) {
      withCompilerRuntime(runtime, () => {
        expect(() => assertValidGeneratedJs('', 'Empty.vue')).not.toThrow()
        expect(() => assertValidGeneratedJs('const ok = 1\n', 'Ok.vue')).not.toThrow()

        let caught: unknown
        try {
          assertValidGeneratedJs(malformed, 'src/Broken.vue')
        } catch (err) {
          caught = err
        }
        expect(caught).toBeInstanceOf(VueStaticCompileError)
        const err = caught as VueStaticCompileError
        expect(err.diagnostic.code).toBe('CODEGEN_SYNTAX_ERROR')
        expect(err.diagnostic.file).toBe('src/Broken.vue')
        expect(err.diagnostic.line).toBe(2)
        expect(err.diagnostic.message).toContain('Generated JavaScript contains a syntax error')
      })
    }
  })

  it('guards generateComponentJs output against malformed emitted expressions', () => {
    const sfc = parseSfc(
      `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
</script>
<template><span>{{ count }}</span></template>
`,
      'src/InvalidExpr.vue',
    )
    const analyzed = analyzeScript(sfc)
    const bindings = createEmptyBindings()
    bindings.elementVarBySelector.set('data-el=1', {
      varName: 'el1',
      attrName: 'data-el',
      attrValue: '1',
    })
    bindings.textBindings.push({
      varName: 'el1',
      expr: 'count + (',
    })

    let caught: unknown
    try {
      generateComponentJs({
        sfc,
        analyzed,
        bindings,
        staticScope: {},
        isRoot: true,
        componentPascalName: 'InvalidExpr',
        scopeAttr: null,
        scopeMatcher: null,
        runtimePropNames: new Set(),
        jsFileName: 'assets/js/pages/index.js',
      })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const err = caught as VueStaticCompileError
    expect(err.diagnostic.code).toBe('CODEGEN_SYNTAX_ERROR')
    expect(err.diagnostic.file).toBe('src/InvalidExpr.vue')
  })
})
