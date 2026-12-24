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

describe('generateVirtualTsForSfc tolerant mode', () => {
  it('preserves strict throw behavior when tolerant is false (default)', () => {
    const source = `<script setup lang="ts">
const user = { name: 'Ada' }
</script>
<template>
  <div>{{ user. }}</div>
</template>
`
    expect(() => generateVirtualTsForSfc(source, '/app/Strict.vue')).toThrow(
      /SFC_PARSE_ERROR|Failed/,
    )
  })

  it('recovers incomplete member access in mustache, directive, v-if, and v-for with exact dot offset', () => {
    const source = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import Child from './Child.vue'

interface User { name: string; age: number }
const { cfg } = defineProps<{ cfg: { size: string } }>()
const user = ref<User>({ name: 'Ada', age: 30 })
const items = ref<User[]>([])
</script>
<template>
  <section v-if="user.">
    <h1>{{ user. }}</h1>
    <Child :label="user." :size="cfg." />
    <p :title="cfg.">hi</p>
    <ul>
      <li v-for="item in items.">{{ item. }}</li>
    </ul>
  </section>
</template>
`
    const res = generateVirtualTsForSfc(source, '/app/Editing.vue', { tolerant: true })
    expect(res.hasScript).toBe(true)
    expect(res.hasTemplate).toBe(true)
    assertDisjointMonotonic(res.spans)

    // Ref-backed `user` and `items` must still be unwrapped so completions see `User` not `Ref<User>`
    expect(res.code).toContain('const user = __vstUnwrap(__vstRaw_user);')
    expect(res.code).toContain('const items = __vstUnwrap(__vstRaw_items);')
    expect(res.code).toContain('void (user.);')
    expect(res.code).toContain('if (user.) {')
    expect(res.code).toContain('"label": (user.)')
    expect(res.code).toContain('"size": (cfg.)')
    expect(res.code).toContain('for (const item of __vstForValues(items.))')

    // Verify exact cursor offset right after the dot in `{{ user. }}`
    const mustacheDotOrig = source.indexOf('{{ user. }}') + '{{ user.'.length
    const lines = res.code.split('\n')
    const lineIdx = lines.findIndex((l) => l.includes('void (user.);'))
    expect(lineIdx).toBeGreaterThan(-1)
    const afterDotCol = lines[lineIdx]!.indexOf('user.') + 'user.'.length + 1
    const mapped = mapVirtualOffsetToSfc(source, res.code, res.spans, lineIdx + 1, afterDotCol)
    expect(mapped).not.toBeNull()
    expect(mapped!.offset).toBe(mustacheDotOrig)
    expect(source.slice(mapped!.offset - 5, mapped!.offset)).toBe('user.')
  })

  it('recovers <script setup> and valid sibling nodes when template markup or expressions are broken', () => {
    const brokenSibling = `<script setup lang="ts">
const title = 'Hello'
const count = 42
</script>
<template>
  <div><span :x="title"</div>
  <p>{{ count }}</p>
  <p>{{ "unterminated }}</p>
  <p>{{ fn(title. }}</p>
</template>
`
    const res = generateVirtualTsForSfc(brokenSibling, '/app/Broken.vue', { tolerant: true })
    expect(res.hasScript).toBe(true)
    expect(res.code).toContain("const title = 'Hello'")
    expect(res.code).toContain('const count = 42')
    expect(res.code).toContain('void (count);')
    expect(res.code).toContain('void (undefined);')
    expect(res.code).toContain('void (fn(title.));')
    assertDisjointMonotonic(res.spans)

    const brokenScript = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const user = ref({ name: 'Ada' })
const x = user.
</script>
<template>
  <div>{{ user }}</div>
</template>
`
    const resScript = generateVirtualTsForSfc(brokenScript, '/app/BrokenScript.vue', {
      tolerant: true,
    })
    expect(resScript.hasScript).toBe(true)
    expect(resScript.code).toContain("import { ref } from '@vue-static-template/core'")
    expect(resScript.code).toContain('const x = user.')
    assertDisjointMonotonic(resScript.spans)
  })
})

describe('Content Mapper standalone mode (no helpersImport / no resolveVueImport)', () => {
  it('typechecks local and declarationOnly external components with tsc both with and without client.d.ts', () => {
    const childSfc = `<script setup lang="ts">
export interface BadgeProps { label: string; count?: number }
defineProps<BadgeProps>()
const emit = defineEmits<{ pick: [id: number] }>()
defineSlots<{ default(props: { active: boolean }): unknown }>()
const value = defineModel<string>({ default: '' })
</script>
<template>
  <button @click="emit('pick', 1)">{{ label }} {{ value }}<slot :active="true" /></button>
</template>
`
    const parentSfc = `<script setup lang="ts">
import { ref } from './reactivity.js'
import ExtBadge from './ExtBadge.js'
import LocalBadge from './LocalBadge.js'

const text = ref('ok')
function onPick(id: number) {
  void id
}
</script>
<template>
  <LocalBadge :label="text" @pick="onPick" v-model="text">
    <template #default="{ active }">{{ active ? 'yes' : 'no' }}</template>
  </LocalBadge>
  <ExtBadge :label="text" :count="2" @pick="onPick" />
</template>
`
    const extVirtual = generateVirtualTsForSfc(childSfc, '/app/node_modules/ui/ExtBadge.vue', {
      declarationOnly: true,
      frameworkTypesPackage: './reactivity.js',
    })
    const localVirtual = generateVirtualTsForSfc(childSfc, '/app/src/LocalBadge.vue', {
      frameworkTypesPackage: './reactivity.js',
    })
    const parentVirtual = generateVirtualTsForSfc(parentSfc, '/app/src/App.vue', {
      frameworkTypesPackage: './reactivity.js',
    })

    expect(localVirtual.code).toContain('declare function defineProps')
    expect(localVirtual.code).toContain('declare function defineEmits')
    expect(localVirtual.code).toContain('declare function defineSlots')
    expect(localVirtual.code).toContain('declare function defineModel')
    expect(extVirtual.code).toContain(
      '__VstComponentProps<(BadgeProps & { "modelValue"?: string })',
    )

    const tscBin = path.resolve(import.meta.dirname, '../../../../node_modules/.bin/tsc')
    const clientDts = path.resolve(import.meta.dirname, '../../client.d.ts')

    for (const includeClientDts of [false, true]) {
      const dir = mkdtempSync(path.join(tmpdir(), 'vst-mapper-standalone-'))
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
        writeFileSync(path.join(dir, 'ExtBadge.ts'), extVirtual.code)
        writeFileSync(path.join(dir, 'LocalBadge.ts'), localVirtual.code)
        writeFileSync(path.join(dir, 'App.ts'), parentVirtual.code)
        if (includeClientDts) {
          writeFileSync(
            path.join(dir, 'env.d.ts'),
            `/// <reference path=${JSON.stringify(clientDts)} />\n`,
          )
        }
        writeFileSync(
          path.join(dir, 'tsconfig.json'),
          JSON.stringify({
            compilerOptions: {
              strict: true,
              noEmit: true,
              noUnusedLocals: true,
              noUnusedParameters: true,
              verbatimModuleSyntax: true,
              module: 'ESNext',
              moduleResolution: 'Bundler',
              target: 'ESNext',
              lib: ['ES2023', 'DOM'],
            },
            include: ['./*.ts'],
          }),
        )
        const res = spawnSync(tscBin, ['-p', path.join(dir, 'tsconfig.json')], {
          encoding: 'utf8',
        })
        expect(res.stdout + res.stderr, `includeClientDts=${includeClientDts}`).toBe('')
        expect(res.status, `includeClientDts=${includeClientDts}`).toBe(0)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  }, 30_000)
})
