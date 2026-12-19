import { describe, expect, it } from 'vitest'
import { compileSfc as compileSfcBrowser } from '../../src/browser.js'
import { collectRefMutationsAndEscapes } from '../../src/codegen/helpers/pruning/ast.js'
import { compileSfc as compileSfcNode } from '../../src/index.js'
import { withCompilerRuntime } from '../../src/runtime/adapter.js'
import { browserRuntime } from '../../src/runtime/browser.js'
import { nodeRuntime } from '../../src/runtime/node.js'
import { stripTypeScriptBrowser } from '../../src/runtime/ts-strip.js'
import {
  analyzeAstScope,
  collectBindingNames,
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  parseJsExpression,
  parseScriptAst,
} from '../../src/utils/ast.js'

const RUNTIMES = [
  ['node (oxc-parser)', nodeRuntime],
  ['browser (babelParse)', browserRuntime],
] as const

describe('browser TypeScript stripping via sucrase', () => {
  it('strips type-only and mixed imports cleanly while preserving value and side-effect imports', () => {
    expect(stripTypeScriptBrowser("import type { Ref } from 'vue'")).toBe('')
    expect(stripTypeScriptBrowser("import type Foo from 'pkg'")).toBe('')
    expect(stripTypeScriptBrowser("import { type Foo, type Bar } from 'pkg'")).toBe('')
    expect(stripTypeScriptBrowser("import { type Foo, bar } from 'pkg'")).toBe(
      "import { bar } from 'pkg'",
    )
    expect(stripTypeScriptBrowser("import { bar, type Foo } from 'pkg'")).toBe(
      "import { bar } from 'pkg'",
    )
    expect(stripTypeScriptBrowser("import { a as b, type c as d } from 'pkg'")).toBe(
      "import { a as b } from 'pkg'",
    )
    expect(stripTypeScriptBrowser("import Default, { type Foo } from 'pkg'")).toBe(
      "import Default from 'pkg'",
    )
    expect(stripTypeScriptBrowser("import Default, { bar, type Foo } from 'pkg'")).toBe(
      "import Default, { bar } from 'pkg'",
    )
    expect(stripTypeScriptBrowser("import * as ns from 'pkg'")).toBe("import * as ns from 'pkg'")
    expect(stripTypeScriptBrowser("import 'side-effect'")).toBe("import 'side-effect'")
  })

  it('strips modern TS syntax (as, satisfies, generics, enums, abstract, param props) and keeps PURE comments', () => {
    const tsCode = `
interface Config { count: number }
type Mode = 'a' | 'b'
declare const env: string
export type { Config }
enum Status { Ready = 'ready', Done = 'done' }
const enum Code { Ok = 200 }
abstract class Base { abstract run(): void }
class Runner<T extends Config> extends Base implements Config {
  override run(): void {}
  constructor(public count: number, private tag?: string) { super() }
}
const makeMap = Map<string, number>
const obj = { count: 1 } as const satisfies Config
const val = /*#__PURE__*/ fn<Mode>(env!, obj.count as unknown as number)
function withThis(this: Window, { count = 0 }: Config): Status {
  return count > 0 ? Status.Done : Status.Ready
}
const okCode = Code.Ok
`
    const js = stripTypeScriptBrowser(tsCode, 'modern.ts')
    expect(js).not.toContain('interface Config')
    expect(js).not.toContain('type Mode')
    expect(js).not.toContain('declare const')
    expect(js).not.toContain('satisfies')
    expect(js).not.toContain('implements')
    expect(js).not.toContain('abstract')
    expect(js).not.toContain('override')
    expect(js).toContain('/*#__PURE__*/')
    expect(js).toContain('this.count = count')
    expect(js).toContain('const makeMap = Map')
    expect(() => new Function(js)).not.toThrow()
  })

  it('compiles SFCs using enums, satisfies, and instantiation expressions in both Node and Browser', async () => {
    const sfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
enum Direction { Up = 1, Down = -1 }
const step = ref<number>(0)
function move(dir: Direction): void {
  const makeSet = Set<number>
  const seen = new makeSet()
  const delta = (dir satisfies number) as number
  step.value += delta
  seen.add(step.value)
}
</script>
<template>
  <button type="button" @click="move(Direction.Up)">{{ step }}</button>
</template>
`
    const [nodeRes, browserRes] = await Promise.all([
      compileSfcNode(sfc, 'EnumCounter.vue', { format: false }),
      compileSfcBrowser(sfc, 'EnumCounter.vue', { format: false }),
    ])
    for (const res of [nodeRes, browserRes]) {
      expect(res.hasInteraction).toBe(true)
      expect(res.js).not.toContain('satisfies')
      expect(res.js).not.toContain(': Direction')
      expect(res.js).not.toContain(': void')
      expect(() => new Function(res.js.replace(/^export /gm, ''))).not.toThrow()
    }
  })
})

describe('unified TS-aware AST scope analysis via estree-walker + periscopic', () => {
  for (const [label, runtime] of RUNTIMES) {
    describe(label, () => {
      it('skips TS type-only nodes and fields without leaking type names as free identifiers', () => {
        withCompilerRuntime(runtime, () => {
          const code = `
import type { ImportedType } from 'pkg'
interface LocalIface { a: ExternalType }
type Alias = AnotherType<NestedType>
enum Mode { A = enumSeed }
function compute<T extends BoundType>(
  a: T = defaultA,
  { [compKey]: b = defaultB }: ParamType = defaultObj,
): ReturnType {
  const v: VarType = (a as CastType) satisfies SatType
  const callRes = helper<CallTypeArg>(v!, Mode.A)
  return callRes + freeOuter
}
`
          const { program, error } = parseScriptAst(code)
          expect(error).toBeNull()
          const ids = [...collectFreeIdentifiersFromNode(program)].sort()
          expect(ids).toEqual([
            'compKey',
            'defaultA',
            'defaultB',
            'defaultObj',
            'enumSeed',
            'freeOuter',
            'helper',
          ])
        })
      })

      it('handles block scoping, var hoisting, inner functions, loops, catch, and shadowing', () => {
        withCompilerRuntime(runtime, () => {
          const code = `
function scopeTest(param: number) {
  {
    let blockOnly = 1
    const constOnly = 2
    var hoistedVar = 3
    function innerFn() { return constOnly }
    use(blockOnly, innerFn())
  }
  use(hoistedVar, blockOnly)
  for (let i = 0; i < limit; i++) { use(i) }
  for (const item of items) { use(item) }
  for (const key in record) { use(key) }
  try {
    risky()
  } catch (err) {
    handle(err)
  }
  {
    const param = shadowedInit
    use(param)
  }
  return param + i
}
`
          const { program, error } = parseScriptAst(code)
          expect(error).toBeNull()
          const ids = [...collectFreeIdentifiersFromNode(program)].sort()
          expect(ids).toEqual([
            'blockOnly',
            'handle',
            'i',
            'items',
            'limit',
            'record',
            'risky',
            'shadowedInit',
            'use',
          ])
        })
      })

      it('handles bare identifiers, destructuring defaults, computed keys, and import.meta in expressions', () => {
        withCompilerRuntime(runtime, () => {
          expect([...extractFreeIdentifiers('count')]).toEqual(['count'])
          expect([...extractFreeIdentifiers('import.meta.env.MODE + label')].sort()).toEqual([
            'label',
          ])
          expect(
            [
              ...extractFreeIdentifiers(
                '(a: Num = ext1, [b = ext2, , ...rest]: Arr, { [dynKey]: c = ext3 }: Obj) => a + b + c + rest.length + ext4',
              ),
            ].sort(),
          ).toEqual(['dynKey', 'ext1', 'ext2', 'ext3', 'ext4'])

          const fnExpr = parseJsExpression('([a, { b: c = 1, ...rest }, ...tail]) => 0').expr
          if (fnExpr.type === 'ArrowFunctionExpression') {
            const names = [...collectBindingNames(fnExpr.params[0]!)].sort()
            expect(names).toEqual(['a', 'c', 'rest', 'tail'])
          }
        })
      })

      it('accurately detects ref mutations/escapes while respecting full lexical shadowing', () => {
        withCompilerRuntime(runtime, () => {
          const refNames = new Set(['count', 'items', 'other'])
          const code = `
function shadowedOnly() {
  for (let count = 0; count < 3; count++) { console.log(count) }
  try { run() } catch (items) { console.log(items) }
  if (ok) { var other = 1 }
  other = 2
  const readOnly = items.value.map((x) => x + count.value)
  return unref(count) + readOnly.length
}
`
          const { program } = parseScriptAst(code)
          const mutated = new Set<string>()
          collectRefMutationsAndEscapes(program, refNames, new Set(), mutated)
          expect([...mutated]).toEqual([])

          const mutCode = `
function realMutations(fallback = count) {
  { let other = 0; other++ }
  other.value++
  ;(items.value as string[]).push(String(fallback))
}
`
          const { program: mutProg } = parseScriptAst(mutCode)
          const detected = new Set<string>()
          collectRefMutationsAndEscapes(mutProg, refNames, new Set(), detected)
          expect([...detected].sort()).toEqual(['count', 'items', 'other'])

          const scopeInfo = analyzeAstScope(mutProg)
          expect(scopeInfo.globals.has('count')).toBe(true)
          expect(scopeInfo.globals.has('fallback')).toBe(false)
        })
      })
    })
  }
})
