import { describe, expect, it, vi } from 'vitest'
import {
  compilePage,
  createCompilePageCache,
  nodeRuntime,
  scanModuleMetadata,
  type CompilerRuntime,
  type StaticDataResolver,
} from '../../src/index.js'
import { withCompilerRuntime } from '../../src/runtime/adapter.js'
import { browserRuntime } from '../../src/runtime/browser.js'
import {
  analyzeAstScope,
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  parseJsExpression,
  parseScriptAst,
} from '../../src/utils/ast.js'
import { checkScriptSyntaxCached, stripTypeScriptCached } from '../../src/utils/eval/ast-cache.js'

function createFallbackRuntime(base: CompilerRuntime): CompilerRuntime {
  return {
    parseScriptAst: (code, enableJsx) => base.parseScriptAst(code, enableJsx),
    parseJsExpression: (code) => base.parseJsExpression(code),
    stripTypeScript: (code, filename) => base.stripTypeScript(code, filename),
    formatCode: (code, parser) => base.formatCode(code, parser),
  }
}

describe('scanModuleMetadata', () => {
  const sampleModule = [
    "import './side.js';",
    "import type { T } from './t.js';",
    "import type {} from './t2.js';",
    "import type from './default-type.js';",
    "import { type OnlyType } from './only-type.js';",
    "import def, { a, type B, c as d } from './mix.js';",
    "import * as ns from './ns.js';",
    "export { x, y } from './reexport.js';",
    "export * from './all.js';",
    "export * as ens from './ens.js';",
    "export type { ET } from './et.js';",
    'const metaUrl = import.meta.url;',
  ].join('\n')

  for (const [label, runtime] of [
    ['nodeRuntime (oxc res.module)', nodeRuntime],
    ['fallback runtime (node parseScriptAst)', createFallbackRuntime(nodeRuntime)],
    ['browserRuntime (Babel AST fallback)', browserRuntime],
  ] as const) {
    it(`extracts deduplicated sources and classifies imports accurately (${label})`, () => {
      const meta = scanModuleMetadata(sampleModule, runtime)
      expect(meta.hasError).toBe(false)
      expect(meta.hasImportMeta).toBe(true)

      expect(meta.sources.map((s) => s.value)).toEqual([
        './side.js',
        './t.js',
        './t2.js',
        './default-type.js',
        './only-type.js',
        './mix.js',
        './ns.js',
        './reexport.js',
        './all.js',
        './ens.js',
      ])

      for (let i = 0; i < meta.sources.length; i++) {
        const src = meta.sources[i]!
        expect(sampleModule.slice(src.start, src.end)).toBe(`'${src.value}'`)
        if (i > 0) {
          expect(src.start).toBeGreaterThan(meta.sources[i - 1]!.start)
        }
      }

      const bySource = new Map(meta.imports.map((imp) => [imp.source, imp]))

      expect(bySource.get('./side.js')).toMatchObject({
        isTypeOnly: false,
        isSideEffectOnly: true,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      expect(bySource.get('./t.js')).toMatchObject({
        isTypeOnly: true,
        isSideEffectOnly: false,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      expect(bySource.get('./t2.js')).toMatchObject({
        isTypeOnly: true,
        isSideEffectOnly: false,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      expect(bySource.get('./default-type.js')).toMatchObject({
        isTypeOnly: false,
        isSideEffectOnly: false,
        hasDefault: true,
        hasNamespace: false,
        named: [],
      })
      expect(bySource.get('./only-type.js')).toMatchObject({
        isTypeOnly: true,
        isSideEffectOnly: false,
        hasDefault: false,
        hasNamespace: false,
        named: [],
      })
      expect(bySource.get('./mix.js')).toMatchObject({
        isTypeOnly: false,
        isSideEffectOnly: false,
        hasDefault: true,
        hasNamespace: false,
        named: ['a', 'c'],
      })
      expect(bySource.get('./ns.js')).toMatchObject({
        isTypeOnly: false,
        isSideEffectOnly: false,
        hasDefault: false,
        hasNamespace: true,
        named: [],
      })
    })

    it(`reports syntax errors cleanly without throwing (${label})`, () => {
      const meta = scanModuleMetadata('import { from ;', runtime)
      expect(meta.hasError).toBe(true)
      expect(meta.sources).toEqual([])
      expect(meta.imports).toEqual([])
      expect(meta.error?.message).toBeTruthy()
    })
  }
})

describe('checkScriptSyntax and runtime caching', () => {
  it('checks syntax via checkScriptSyntax and caches valid JS strings', () => {
    const checkSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.checkScriptSyntax!(code, enableJsx),
    )
    const parseSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.parseScriptAst(code, enableJsx),
    )
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      checkScriptSyntax: checkSpy,
      parseScriptAst: parseSpy,
    }

    const validCode = 'export function initDemo(root) { root.dataset.ok = "1" }'
    expect(checkScriptSyntaxCached(validCode, false, runtime)).toBeNull()
    expect(checkScriptSyntaxCached(validCode, false, runtime)).toBeNull()
    expect(checkSpy).toHaveBeenCalledTimes(1)
    expect(parseSpy).toHaveBeenCalledTimes(0)

    const bad = checkScriptSyntaxCached('const broken = (', false, runtime)
    expect(bad).not.toBeNull()
    expect(bad!.message.length).toBeGreaterThan(0)
  })

  it('falls back to parseScriptAst when checkScriptSyntax is absent', () => {
    const parseSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.parseScriptAst(code, enableJsx),
    )
    const runtime: CompilerRuntime = {
      ...createFallbackRuntime(nodeRuntime),
      parseScriptAst: parseSpy,
    }

    expect(checkScriptSyntaxCached('export const x = 1', false, runtime)).toBeNull()
    expect(checkScriptSyntaxCached('export const x = 1', false, runtime)).toBeNull()
    expect(parseSpy).toHaveBeenCalledTimes(1)
  })

  it('preserves extractFreeIdentifiers Set mutation safety and replays expression parse errors', () => {
    const exprSpy = vi.fn((code: string) => nodeRuntime.parseJsExpression(code))
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      parseJsExpression: exprSpy,
    }

    withCompilerRuntime(runtime, () => {
      const first = extractFreeIdentifiers('alpha + beta')
      expect([...first].sort()).toEqual(['alpha', 'beta'])
      first.add('injected')
      first.delete('alpha')

      const second = extractFreeIdentifiers('alpha + beta')
      expect([...second].sort()).toEqual(['alpha', 'beta'])
      expect(second.has('injected')).toBe(false)
      expect(exprSpy).toHaveBeenCalledTimes(1)

      let firstError = ''
      let secondError = ''
      try {
        parseJsExpression('1 + (')
      } catch (err) {
        firstError = err instanceof Error ? err.message : String(err)
      }
      try {
        parseJsExpression('1 + (')
      } catch (err) {
        secondError = err instanceof Error ? err.message : String(err)
      }
      expect(firstError.length).toBeGreaterThan(0)
      expect(secondError).toBe(firstError)
      expect(exprSpy).toHaveBeenCalledTimes(2)
    })
  })

  it('caches stripTypeScript by filename and code and caches analyzeAstScope per AST node', () => {
    const stripSpy = vi.fn((code: string, filename?: string) =>
      nodeRuntime.stripTypeScript(code, filename),
    )
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      stripTypeScript: stripSpy,
    }

    const tsCode = 'const n: number = 1'
    expect(stripTypeScriptCached(tsCode, 'a.ts', runtime)).toBe('const n = 1;')
    expect(stripTypeScriptCached(tsCode, 'a.ts', runtime)).toBe('const n = 1;')
    expect(stripSpy).toHaveBeenCalledTimes(1)
    expect(stripTypeScriptCached(tsCode, 'b.ts', runtime)).toBe('const n = 1;')
    expect(stripSpy).toHaveBeenCalledTimes(2)

    withCompilerRuntime(runtime, () => {
      const { program } = parseScriptAst('const local = extA + extB', false)
      const a1 = analyzeAstScope(program)
      const a2 = analyzeAstScope(program)
      expect(a1).toBe(a2)

      const out = collectFreeIdentifiersFromNode(program)
      out.add('mutated')
      expect(a1.globals.has('mutated')).toBe(false)
      expect([...collectFreeIdentifiersFromNode(program)].sort()).toEqual(['extA', 'extB'])
    })
  })
})

describe('multi-page CompilePageCache parse deduplication', () => {
  it('reuses cached scriptAst and skips repeated syntax checks across pages', async () => {
    const files: Record<string, string> = {
      '/app/Counter.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { label } = defineProps<{ label: string }>()
const count = ref<number>(0)
function inc(): void { count.value++ }
</script>
<template>
  <button type="button" @click="inc">{{ label }}: {{ count }}</button>
</template>
`,
      '/app/PageA.vue': `
<script setup lang="ts">
import Counter from './Counter.vue'
</script>
<template><main><Counter label="A" /></main></template>
`,
      '/app/PageB.vue': `
<script setup lang="ts">
import Counter from './Counter.vue'
</script>
<template><main><Counter label="B" /></main></template>
`,
      '/app/PageC.vue': `
<script setup lang="ts">
import Counter from './Counter.vue'
</script>
<template><main><Counter label="C" /></main></template>
`,
    }

    const resolver: StaticDataResolver = {
      resolveImport(specifier) {
        if (specifier === './Counter.vue') return '/app/Counter.vue'
        return null
      },
      readFile(filePath) {
        const content = files[filePath]
        if (!content) throw new Error(`Missing ${filePath}`)
        return content
      },
      async loadStaticData() {
        return {}
      },
    }

    const parseSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.parseScriptAst(code, enableJsx),
    )
    const checkSpy = vi.fn((code: string, enableJsx?: boolean) =>
      nodeRuntime.checkScriptSyntax!(code, enableJsx),
    )
    const stripSpy = vi.fn((code: string, filename?: string) =>
      nodeRuntime.stripTypeScript(code, filename),
    )
    const runtime: CompilerRuntime = {
      ...nodeRuntime,
      parseScriptAst: parseSpy,
      checkScriptSyntax: checkSpy,
      stripTypeScript: stripSpy,
    }

    const compileCache = createCompilePageCache()
    const [resA, resB, resC] = await Promise.all([
      compilePage({ entryFile: '/app/PageA.vue', resolver, compileCache, runtime, format: false }),
      compilePage({ entryFile: '/app/PageB.vue', resolver, compileCache, runtime, format: false }),
      compilePage({ entryFile: '/app/PageC.vue', resolver, compileCache, runtime, format: false }),
    ])

    expect(resA.html).toContain('A: <span')
    expect(resB.html).toContain('B: <span')
    expect(resC.html).toContain('C: <span')

    // Counter.vue is parsed ONCE across all 3 pages (and reused during JS codegen!)
    const counterScriptParses = parseSpy.mock.calls.filter(([code]) =>
      code.includes('const count = ref<number>(0)'),
    )
    expect(counterScriptParses.length).toBe(1)

    // Counter.vue generated JS is identical across all 3 pages: syntax-checked & TS-stripped ONCE
    const counterStrips = stripSpy.mock.calls.filter(([code]) => code.includes('function inc'))
    expect(counterStrips.length).toBe(1)
    expect(checkSpy.mock.calls.length).toBe(2)
  })
})
