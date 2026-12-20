import { describe, expect, it } from 'vitest'
import { compileSfc, ref } from '../../src/index.js'
import { serializeStaticVarOrThrow } from '../../src/codegen/helpers/local-imports.js'
import { analyzeScript } from '../../src/sfc/analyze-script.js'
import { parseSfc } from '../../src/sfc/parse.js'
import { parseJsExpression, parseScriptAst } from '../../src/utils/ast.js'
import {
  containsRefValue,
  serializeStaticValue,
  trySerializeStaticJsValue,
} from '../../src/utils/eval/serialize.js'
import { isPureStaticExpression } from '../../src/utils/expr.js'

describe('V04-03: pure Set, Map, and RegExp constructors in static evaluation', () => {
  it('evaluates static new Set(...) in v-if with 0 B JS output', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const items = [{ slug: 'lu-button' }, { slug: 'lu-card' }, { slug: 'lu-icon' }]
const thumbASlugs = new Set<string>(['lu-button', 'lu-icon'])
const allSlugs = new Set(items.map((item) => item.slug))
</script>
<template>
  <ul :data-total="allSlugs.size">
    <li v-for="item in items">
      <span v-if="thumbASlugs.has(item.slug)" class="thumb-a">{{ item.slug }}</span>
      <span v-else class="thumb-b">{{ item.slug }}</span>
    </li>
  </ul>
</template>`,
      '/src/StaticSet.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(false)
    expect(res.js).toBe('')
    expect(res.html).toContain('data-total="3"')
    expect(res.html).toContain('<span class="thumb-a">lu-button</span>')
    expect(res.html).toContain('<span class="thumb-b">lu-card</span>')
    expect(res.html).toContain('<span class="thumb-a">lu-icon</span>')
  })

  it('evaluates static new Map(...) in template interpolation with 0 B JS output', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const keys = ['a', 'b']
const labelMap = new Map<string, string>([
  ['a', 'Alpha'],
  ['b', 'Beta'],
])
</script>
<template>
  <dl>
    <dd v-for="key in keys">{{ labelMap.get(key) }}</dd>
  </dl>
</template>`,
      '/src/StaticMap.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(false)
    expect(res.js).toBe('')
    expect(res.html).toContain('<dd>Alpha</dd>')
    expect(res.html).toContain('<dd>Beta</dd>')
  })

  it('evaluates static new RegExp(...) in v-if with 0 B JS output', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
const names = ['lu-button', 'LU-icon', 'plain-card']
const re = new RegExp('^lu-', 'i')
</script>
<template>
  <ul>
    <li v-for="name in names">
      <strong v-if="re.test(name)">{{ name }}</strong>
      <em v-else>{{ name }}</em>
    </li>
  </ul>
</template>`,
      '/src/StaticRegExp.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(false)
    expect(res.js).toBe('')
    expect(res.html).toContain('<strong>lu-button</strong>')
    expect(res.html).toContain('<strong>LU-icon</strong>')
    expect(res.html).toContain('<em>plain-card</em>')
  })

  it('does not treat non-pure constructors or impure arguments as static consts', () => {
    const known = new Set(['items'])
    const reactive = new Set(['count', 'pattern'])

    const checkPure = (expr: string): boolean =>
      isPureStaticExpression(parseJsExpression(expr).expr, known, reactive)

    expect(checkPure("new Set(['a', 'b'])")).toBe(true)
    expect(checkPure("new Map([['a', 1]])")).toBe(true)
    expect(checkPure("new RegExp('^lu-', 'i')")).toBe(true)

    expect(checkPure('new Date()')).toBe(false)
    expect(checkPure("new URL('https://example.com')")).toBe(false)
    expect(checkPure('new CustomClass()')).toBe(false)
    expect(checkPure("new globalThis.Set(['a'])")).toBe(false)
    expect(checkPure('new Set([window.location.pathname])')).toBe(false)
    expect(checkPure('new Set([count.value])')).toBe(false)
    expect(checkPure('new Set([new Date().toISOString()])')).toBe(false)
    expect(checkPure('new RegExp(pattern.value)')).toBe(false)

    const sfc = parseSfc(
      `<script setup lang="ts">
class CustomClass {}
const now = new Date()
const box = new CustomClass()
const allowed = new Set(['a'])
</script>
<template><div>{{ allowed.size }}</div></template>`,
      '/src/NonPureCtor.vue',
    )
    const analyzed = analyzeScript(sfc)
    const staticNames = analyzed.staticConsts.map((c) => c.name)

    expect(staticNames).toEqual(['allowed'])
    expect(staticNames).not.toContain('now')
    expect(staticNames).not.toContain('box')
  })

  it('serializes Set, Map, and RegExp cleanly when used in both static template and script handlers', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const allowed = new Set(['lu-button', 'lu-icon'])
const labels = new Map([['lu-button', 'Button'], ['lu-icon', 'Icon']])
const pattern = new RegExp('^lu-', 'i')

const slug = ref('lu-button')
const status = ref('init')

function inspect() {
  const ok = allowed.has(slug.value) && pattern.test(slug.value)
  status.value = ok ? (labels.get(slug.value) ?? 'none') : 'blocked'
}
</script>
<template>
  <section>
    <p v-if="allowed.has('lu-button') && pattern.test('LU-icon')">{{ labels.get('lu-icon') }}</p>
    <button @click="inspect">{{ status }}</button>
  </section>
</template>`,
      '/src/HybridScriptRuntime.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(true)
    expect(res.html).toContain('<p>Icon</p>')
    expect(res.js).toContain('const allowed = new Set(["lu-button","lu-icon"])')
    expect(res.js).toContain('const labels = new Map([["lu-button","Button"],["lu-icon","Icon"]])')
    expect(res.js).toContain('const pattern = new RegExp("^lu-", "i")')
    expect(res.js).not.toContain('const allowed = {}')
    expect(res.js).not.toContain('const labels = {}')
    expect(res.js).not.toContain('const pattern = {}')

    const parsed = parseScriptAst(res.js)
    expect(parsed.error).toBeNull()
  })

  it('rewrites Set, Map, and RegExp cleanly inside inline reactive template expressions and handlers', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const allowed = new Set(['lu-button', 'lu-icon'])
const labels = new Map([['lu-button', 'Button'], ['lu-icon', 'Icon']])
const pattern = new RegExp('^lu-', 'i')

const active = ref('lu-button')
const matched = ref(false)
function record(ok: boolean) {
  matched.value = ok
}
</script>
<template>
  <div>
    <h1 v-if="allowed.has('lu-icon')">Static Hit</h1>
    <span class="label">{{ labels.get(active) ?? 'Other' }}</span>
    <span class="check">{{ allowed.has(active) && pattern.test(active) }}</span>
    <button @click="record(allowed.has(active) && pattern.test(active))">{{ matched }}</button>
  </div>
</template>`,
      '/src/HybridTemplateRuntime.vue',
      { format: false },
    )

    expect(res.hasInteraction).toBe(true)
    expect(res.html).toContain('<h1>Static Hit</h1>')
    expect(res.html).toContain('>Button</span>')
    expect(res.html).toContain('>true</span>')
    expect(res.js).toContain('(new Set(["lu-button","lu-icon"])).has(active)')
    expect(res.js).toContain('(new Map([["lu-button","Button"],["lu-icon","Icon"]])).get(active)')
    expect(res.js).toContain('(new RegExp("^lu-", "i")).test(active)')

    const parsed = parseScriptAst(res.js)
    expect(parsed.error).toBeNull()
  })

  it('serializes nested Set/Map/RegExp values and rejects non-serializable values in serializeStaticVarOrThrow', () => {
    const nested = {
      set: new Set(['a', 'b']),
      emptySet: new Set(),
      map: new Map([['k', new RegExp('\\d+\\.\\d+')]]),
      emptyMap: new Map(),
      re: new RegExp('^lu-', 'gi'),
    }
    const code = serializeStaticVarOrThrow('nested', nested, '/src/Test.vue')
    const revived = new Function(`return (${code})`)() as typeof nested

    expect(revived.set).toBeInstanceOf(Set)
    expect([...revived.set]).toEqual(['a', 'b'])
    expect(revived.emptySet).toBeInstanceOf(Set)
    expect(revived.emptySet.size).toBe(0)
    expect(revived.map).toBeInstanceOf(Map)
    expect(revived.map.get('k')).toBeInstanceOf(RegExp)
    expect(revived.map.get('k')?.test('3.14')).toBe(true)
    expect(revived.map.get('k')?.test('3a14')).toBe(false)
    expect(revived.emptyMap).toBeInstanceOf(Map)
    expect(revived.emptyMap.size).toBe(0)
    expect(revived.re).toBeInstanceOf(RegExp)
    expect(revived.re.flags).toBe('gi')
    expect(revived.re.test('LU-button')).toBe(true)

    expect(() => serializeStaticVarOrThrow('now', new Date(), '/src/Test.vue')).toThrow(
      /NON_SERIALIZABLE_STATIC_VALUE/,
    )
    expect(() => serializeStaticVarOrThrow('badSet', new Set([() => 1]), '/src/Test.vue')).toThrow(
      /NON_SERIALIZABLE_STATIC_VALUE/,
    )

    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(() => serializeStaticVarOrThrow('cyclic', cyclic, '/src/Test.vue')).toThrow(
      /NON_SERIALIZABLE_STATIC_VALUE/,
    )
  })

  it('emits computed ["__proto__"] own property without mutating [[Prototype]]', () => {
    const payload = JSON.parse('{"__proto__":{"polluted":true},"safe":"ok"}') as Record<
      string,
      unknown
    >
    const strictCode = trySerializeStaticJsValue(payload)
    expect(strictCode).toContain('["__proto__"]:{"polluted":true}')

    const revived = new Function(`return (${strictCode!})`)() as Record<string, unknown>
    expect(Object.prototype.hasOwnProperty.call(revived, '__proto__')).toBe(true)
    expect(Object.getPrototypeOf(revived)).toBe(Object.prototype)
    expect((revived as { polluted?: unknown }).polluted).toBeUndefined()
    expect(revived['__proto__']).toEqual({ polluted: true })
    expect(revived.safe).toBe('ok')
  })

  it('detects nested Ref values inside Set and Map in containsRefValue', () => {
    const count = ref(1)
    expect(containsRefValue(new Set(['a', 'b']))).toBe(false)
    expect(containsRefValue(new Set(['a', count]))).toBe(true)
    expect(containsRefValue(new Set([{ nested: count }]))).toBe(true)
    expect(containsRefValue(new Map<string, unknown>([['k', 'v']]))).toBe(false)
    expect(containsRefValue(new Map<string, unknown>([['k', count]]))).toBe(true)
    expect(containsRefValue(new Map<unknown, string>([[count, 'v']]))).toBe(true)
  })

  it('preserves Set, Map, RegExp, and ["__proto__"] inside partial objects in serializeStaticValue', () => {
    const partial = JSON.parse('{"__proto__":{"own":1}}') as Record<string, unknown>
    partial.tags = new Set(['vue', 'ssg'])
    partial.map = new Map([['a', 1]])
    partial.re = /^lu-/i
    partial.helper = () => 'omitted'

    const code = serializeStaticValue(partial)
    expect(code).not.toContain('"tags":{}')
    expect(code).not.toContain('"map":{}')
    expect(code).not.toContain('"re":{}')

    const revived = new Function(`return (${code})`)() as {
      tags: Set<string>
      map: Map<string, number>
      re: RegExp
      helper?: unknown
    }
    expect(revived.tags).toBeInstanceOf(Set)
    expect([...revived.tags]).toEqual(['vue', 'ssg'])
    expect(revived.map).toBeInstanceOf(Map)
    expect(revived.map.get('a')).toBe(1)
    expect(revived.re).toBeInstanceOf(RegExp)
    expect(revived.re.test('LU-card')).toBe(true)
    expect('helper' in revived).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(revived, '__proto__')).toBe(true)
  })
})
