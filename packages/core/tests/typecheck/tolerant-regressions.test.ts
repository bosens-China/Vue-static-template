import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  generateVirtualTsForSfc,
  mapVirtualOffsetToSfc,
  type VirtualTsSpan,
} from '../../src/index.js'
import { analyzeTolerantExpr } from '../../src/typecheck/helpers/tolerant-parse.js'

const tscBin = path.resolve(import.meta.dirname, '../../../../node_modules/.bin/tsc')

function assertDisjointMonotonic(spans: readonly VirtualTsSpan[]): void {
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i]!
    expect(s.start).toBeGreaterThanOrEqual(0)
    expect(s.origStart).toBeGreaterThanOrEqual(0)
    expect(s.end).toBeGreaterThan(s.start)
    expect(s.origEnd).toBeGreaterThan(s.origStart)
    if (i > 0) expect(spans[i - 1]!.end).toBeLessThanOrEqual(s.start)
  }
}

function runTscOnVirtualFiles(files: Record<string, string>): { status: number; output: string } {
  const dir = mkdtempSync(path.join(tmpdir(), 'vst-core-tolerant-'))
  try {
    writeFileSync(
      path.join(dir, 'reactivity.d.ts'),
      `export interface Ref<T = unknown> { value: T }
export interface ShallowRef<T = unknown> { value: T }
export interface ComputedRef<T = unknown> { readonly value: T }
export interface TemplateRef<T = unknown> { readonly value: T }
export declare function ref<T>(value: T): Ref<T>
`,
    )
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(path.join(dir, name), content)
    }
    writeFileSync(
      path.join(dir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noEmit: true,
          module: 'ESNext',
          moduleResolution: 'Bundler',
          target: 'ESNext',
          lib: ['ES2023', 'DOM'],
        },
        include: ['./*.ts'],
      }),
    )
    const res = spawnSync(tscBin, ['-p', path.join(dir, 'tsconfig.json')], { encoding: 'utf8' })
    return { status: res.status ?? 1, output: (res.stdout ?? '') + (res.stderr ?? '') }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('tolerant mode regressions (Carbon #2, #7)', () => {
  it('fast-paths valid regex literals, nested backtick templates, and trailing // comments under tsc', () => {
    const badgeSfc = `<script setup lang="ts">
defineProps<{ active?: boolean; label?: string }>()
</script>
<template><span>{{ label }}</span></template>
`
    const pageSfc = `<script setup lang="ts">
import { ref } from './reactivity.js'
import Badge from './Badge.js'

const text = ref('hello (world)')
const url = ref('https://example.com')
const count = ref(1)
const items = ref(['(a)', 'b'])
function fn(v: boolean): boolean {
  return v
}
</script>
<template>
  <div>{{ text.replace(/\\(/g, "") }}</div>
  <div>{{ fn(/\\/\\//.test(url)) }}</div>
  <Badge :active="/'/.test(text)" :label="\`\${text.replace('\`', '')}\`" />
  <div>{{
    count + 1 // note
  }}</div>
  <Badge :label="
    text // prop comment
  " />
  <ul>
    <li v-for="item in items.filter((s) => /\\(/.test(s))">{{ item }}</li>
  </ul>
</template>
`
    const badgeVirtual = generateVirtualTsForSfc(badgeSfc, '/app/Badge.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })
    const pageVirtual = generateVirtualTsForSfc(pageSfc, '/app/Page.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })

    assertDisjointMonotonic(pageVirtual.spans)
    expect(pageVirtual.code).toContain('void (text.replace(/\\(/g, ""));')
    expect(pageVirtual.code).toContain('void (fn(/\\/\\//.test(url)));')
    expect(pageVirtual.code).toContain('"active": (/\'/.test(text))')
    expect(pageVirtual.code).toContain("\"label\": (`${text.replace('`', '')}`)")
    expect(pageVirtual.code).toContain('void (count + 1 // note\n);')
    expect(pageVirtual.code).toContain('"label": (text // prop comment\n)')
    expect(pageVirtual.code).toContain('const count = __vstUnwrap(__vstRaw_count);')

    const tsc = runTscOnVirtualFiles({
      'Badge.ts': badgeVirtual.code,
      'Page.ts': pageVirtual.code,
    })
    expect(tsc.output).toBe('')
    expect(tsc.status).toBe(0)
  }, 30_000)

  it('tracks nested ${...} brace depth inside template literals in analyzeTolerantExpr', () => {
    expect(analyzeTolerantExpr("`${text.replace('`', '')}`")).toEqual({
      status: 'ok',
      closingSuffix: '',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr("`${text.replace('`', user.")).toEqual({
      status: 'ok',
      closingSuffix: ')}`',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('`${({ a: 1 }).')).toEqual({
      status: 'ok',
      closingSuffix: '}`',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('fn(user. // note')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: true,
    })
    expect(analyzeTolerantExpr('user.name)')).toEqual({ status: 'skip' })
    expect(analyzeTolerantExpr('"unclosed')).toEqual({ status: 'skip' })
    expect(analyzeTolerantExpr('`unclosed')).toEqual({ status: 'skip' })
  })

  it('reports tsc errors mapped to .vue lines for broken syntax without corrupting siblings', () => {
    const brokenCases = [
      { label: 'unmatched-paren', lineText: '<div>{{ user.name) }}</div>', token: 'user.name)' },
      { label: 'unclosed-string', lineText: '<div>{{ "unclosed }}</div>', token: '"unclosed' },
    ]

    for (const tc of brokenCases) {
      const sfc = `<script setup lang="ts">
const user = { name: 'Ada' }
const okCount = 42
</script>
<template>
  ${tc.lineText}
  <p>{{ okCount }}</p>
</template>
`
      const virtual = generateVirtualTsForSfc(sfc, '/app/Broken.vue', {
        tolerant: true,
        frameworkTypesPackage: './reactivity.js',
      })
      assertDisjointMonotonic(virtual.spans)
      expect(virtual.code).not.toContain('void (undefined);')
      expect(virtual.code).toContain('void (okCount);')

      const tsc = runTscOnVirtualFiles({ 'Broken.ts': virtual.code })
      expect(tsc.status, tc.label).not.toBe(0)

      const diagMatch = /Broken\.ts\((\d+),(\d+)\): error TS\d+:/.exec(tsc.output)
      expect(diagMatch, `${tc.label}: ${tsc.output}`).not.toBeNull()
      const virtLine = Number(diagMatch![1])
      const virtCol = Number(diagMatch![2])
      const mapped = mapVirtualOffsetToSfc(sfc, virtual.code, virtual.spans, virtLine, virtCol)
      expect(mapped, tc.label).not.toBeNull()
      expect(mapped!.line, tc.label).toBe(6)
      expect(sfc.split('\n')[mapped!.line - 1]!, tc.label).toContain(tc.token)
    }
  }, 30_000)

  it('hoists multiline imports and side-effect imports in raw script fallback', () => {
    const sfc = `<script setup lang="ts">
import './styles.css'
import {
  Foo,
  Bar,
} from './types'
import type {
  Baz,
} from './baz'
/*
import FakeFromComment from './fake-comment'
*/
const tpl = \`
import FakeFromTemplate from './fake-template'
\`
const lazy = () => import('./lazy.vue')
const meta = import.meta.url
const x = Foo.
</script>
<template>
  <div>{{ x }}</div>
</template>
`
    const res = generateVirtualTsForSfc(sfc, '/app/BrokenMultilineImport.vue', {
      tolerant: true,
    })
    assertDisjointMonotonic(res.spans)

    const setupIdx = res.code.indexOf('function __vstSetup()')
    expect(setupIdx).toBeGreaterThan(-1)
    const beforeSetup = res.code.slice(0, setupIdx)
    const insideSetup = res.code.slice(setupIdx)

    // Real top-level multiline and side-effect imports must be hoisted above `__vstSetup`.
    expect(beforeSetup).toContain("import './styles.css'")
    expect(beforeSetup).toContain("import {\n  Foo,\n  Bar,\n} from './types'")
    expect(beforeSetup).toContain("import type {\n  Baz,\n} from './baz'")

    // None of the hoisted imports may leak into `__vstSetup()`.
    expect(insideSetup).not.toContain("import './styles.css'")
    expect(insideSetup).not.toContain("} from './types'")
    expect(insideSetup).not.toContain("} from './baz'")

    // Non-declaration imports and commented/template strings must stay inside `__vstSetup()`.
    expect(beforeSetup).not.toContain('FakeFromComment')
    expect(beforeSetup).not.toContain('FakeFromTemplate')
    expect(beforeSetup).not.toContain('./lazy.vue')
    expect(beforeSetup).not.toContain('import.meta.url')
    expect(insideSetup).toContain("const lazy = () => import('./lazy.vue')")
    expect(insideSetup).toContain('const meta = import.meta.url')
    expect(insideSetup).toContain('const x = Foo.')

    // Verify 1:1 source mapping on hoisted multiline import line (`Foo,`).
    const lines = res.code.split('\n')
    const fooLineIdx = lines.findIndex((l) => l.trim() === 'Foo,')
    expect(fooLineIdx).toBeGreaterThan(-1)
    const fooCol = lines[fooLineIdx]!.indexOf('Foo') + 1
    const mapped = mapVirtualOffsetToSfc(sfc, res.code, res.spans, fooLineIdx + 1, fooCol)
    expect(mapped).not.toBeNull()
    expect(mapped!.kind).toBe('script')
    expect(sfc.split('\n')[mapped!.line - 1]!.trim()).toBe('Foo,')
  })

  it('keeps __vstSetup() balanced on unclosed scoped-slot destructuring in tolerant mode', () => {
    const listSfc = `<script setup lang="ts">
defineProps<{ items: string[] }>()
</script>
<template><slot :item="items[0]" /></template>
`
    const wrapperSfc = `<script setup lang="ts">
import List from './List.js'
defineProps<{ requiredTitle: string }>()
</script>
<template>
  <List :items="['a']" #default="{ item">
    <span>{{ item }}</span>
  </List>
</template>
`
    const parentSfc = `<script setup lang="ts">
import Wrapper from './Wrapper.js'
</script>
<template><Wrapper /></template>
`
    const listVirtual = generateVirtualTsForSfc(listSfc, '/app/List.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })
    const wrapperVirtual = generateVirtualTsForSfc(wrapperSfc, '/app/Wrapper.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })
    const parentVirtual = generateVirtualTsForSfc(parentSfc, '/app/Parent.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })

    assertDisjointMonotonic(wrapperVirtual.spans)
    expect(wrapperVirtual.code).toContain('const { item} = __vstSlotProps(')
    expect(wrapperVirtual.code).toContain('export default __vstDefault')

    const tsc = runTscOnVirtualFiles({
      'List.ts': listVirtual.code,
      'Wrapper.ts': wrapperVirtual.code,
      'Parent.ts': parentVirtual.code,
    })
    expect(tsc.output).not.toContain('Wrapper.ts')
    expect(tsc.output).toContain('Parent.ts')
    expect(tsc.output).toContain('requiredTitle')

    // Unfixable binding syntax (`{ item:`) must skip rather than unbalancing braces.
    const invalidSlotSfc = `<script setup lang="ts">
import List from './List.js'
</script>
<template><List :items="['a']" #default="{ item:"><span>ok</span></List></template>
`
    const invalidVirtual = generateVirtualTsForSfc(invalidSlotSfc, '/app/InvalidSlot.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })
    assertDisjointMonotonic(invalidVirtual.spans)
    expect(invalidVirtual.code).toContain('export default __vstDefault')
    const invalidTsc = runTscOnVirtualFiles({
      'List.ts': listVirtual.code,
      'InvalidSlot.ts': invalidVirtual.code,
    })
    expect(invalidTsc.output).toBe('')
    expect(invalidTsc.status).toBe(0)
  }, 30_000)

  it('tracks regex literals without miscounting brackets or division in analyzeTolerantExpr', () => {
    expect(analyzeTolerantExpr('text.replace(/\\(/g, user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('text.replace(/[(/\'"]/g, user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('text.replace(/\\/(foo)/g, user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr("typeof /\\(/g === 'object' && fn(user.")).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('a / b + fn(user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('(a + b) / 2 + fn(user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('arr[0] / 2 + fn(user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('obj.return / 2 + fn(user.')).toEqual({
      status: 'ok',
      closingSuffix: ')',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('`${text.replace(/\\(/g, user.')).toEqual({
      status: 'ok',
      closingSuffix: ')}`',
      needsTrailingNewline: false,
    })
    expect(analyzeTolerantExpr('text.replace(/unclosed')).toEqual({ status: 'skip' })

    const sfc = `<script setup lang="ts">
import { ref } from './reactivity.js'
const text = ref('a(b)')
const user = ref({ name: 'Ada' })
</script>
<template><div>{{ text.replace(/\\(/g, user. }}</div></template>
`
    const virtual = generateVirtualTsForSfc(sfc, '/app/RegexMidEdit.vue', {
      tolerant: true,
      frameworkTypesPackage: './reactivity.js',
    })
    assertDisjointMonotonic(virtual.spans)
    expect(virtual.code).toContain('void (text.replace(/\\(/g, user.));')
    expect(virtual.code).not.toContain('user.)));')
    expect(virtual.code).toContain('const text = __vstUnwrap(__vstRaw_text);')
    expect(virtual.code).toContain('const user = __vstUnwrap(__vstRaw_user);')
  })
})
