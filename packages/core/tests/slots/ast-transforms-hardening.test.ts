import { describe, expect, it } from 'vitest'
import { compileSfc } from '../../src/index.js'
import { compileSfcBrowser } from '../../src/browser.js'
import * as reactivityRuntime from '../../src/runtime/reactivity.js'
import { rewriteExpressionForRuntime } from '../../src/utils/expr.js'

describe('Task 3: AST-based expression & script transforms (zero regex hacks)', () => {
  it('parenthesizes substituted object literals & negative numbers and respects shadowed const/let/catch + $event AST renaming', async () => {
    const subs = new Map<string, unknown>([
      ['fallbackObj', { a: 1 }],
      ['negFive', -5],
      ['negInf', -Infinity],
      ['negZero', -0],
      ['shadowedVal', 99],
    ])
    const computeds = new Set(['compVal'])
    const eventRenames = new Map([['$event', 'event']])

    expect(rewriteExpressionForRuntime('() => fallbackObj', computeds, new Set(), subs)).toBe(
      '() => ({"a":1})',
    )
    expect(rewriteExpressionForRuntime('count + -negFive', computeds, new Set(), subs)).toBe(
      'count + -(-5)',
    )
    expect(rewriteExpressionForRuntime('negFive ** count', computeds, new Set(), subs)).toBe(
      '(-5) ** count',
    )
    expect(rewriteExpressionForRuntime('[negInf, negZero]', computeds, new Set(), subs)).toBe(
      '[(-Infinity), (-0)]',
    )

    // Shadowed inner const, let, catch must NOT be rewritten
    const shadowedExpr = `(() => { const shadowedVal = 1; let compVal = 2; try { return shadowedVal + compVal } catch ($event) { return $event } })()`
    expect(
      rewriteExpressionForRuntime(
        shadowedExpr,
        computeds,
        new Set(),
        subs,
        new Set(),
        eventRenames,
      ),
    ).toBe(shadowedExpr)

    // $event -> event preserves '$event' strings, obj.$event properties, and expands { $event } shorthand
    const evtExpr = `handle('$event', obj.$event, { $event }, $event)`
    expect(
      rewriteExpressionForRuntime(evtExpr, computeds, new Set(), subs, new Set(), eventRenames),
    ).toBe(`handle('$event', obj.$event, { $event: event }, event)`)

    // End-to-end SFC compilation check with negative static consts, object arrows, and $event edge cases
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(2)
const offset = -5
const base = -2
const fallbackObj = { ok: true }
const logs: unknown[] = []
function record(str: string, prop: unknown, box: unknown, ev: unknown) {
  logs.push([str, prop, box, ev])
}
</script>
<template>
  <p>{{ count + -offset }}|{{ base ** count }}|{{ (() => fallbackObj)().ok }}</p>
  <button @click="record('$event', { $event: 'prop' }.$event, { $event }, $event)">Run</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ExprAst.vue', { format: false })
      expect(res.js).toContain(
        "record('$event', { $event: 'prop' }.$event, { $event: event }, event)",
      )
      expect(() => new Function('document', res.js)).not.toThrow()
    }
  })

  it('handles shadowed .value locals, concise arrow & ReturnStatement mutations under preserveParens:false, and deep ref/Set/Map mutations', async () => {
    const sfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(3)
const option = ref('root')
const form = ref({ name: 'Alice', nested: { hits: 0 } })
const items = ref(['a', 'b'])
const tags = ref(new Set<string>(['init']))
const scores = ref(new Map<string, number>([['k', 1]]))

const reset = () => (count.value = 0)
const bump = () => ++count.value
function setAndReturn(v: number) {
  return (count.value = v)
}
function pickShadowed(list: Array<{ value: string }>) {
  const localCheck = () => {
    const option = { value: 'inner' }
    return option.value
  }
  return list.map((option) => option.value).join(',') + ':' + localCheck()
}
function mutateDeep() {
  form.value.name = 'Bob'
  form.value.nested.hits++
  items.value[0] = 'z'
  tags.value.add('next')
  scores.value.set('k', 9)
}
</script>
<template>
  <p ref="out">{{ [count, option, form.name, form.nested.hits, items[0], tags.size, scores.get('k')].join('|') }}</p>
  <button ref="bReset" @click="reset">Reset</button>
  <button ref="bBump" @click="bump">Bump</button>
  <button ref="bDeep" @click="mutateDeep">Deep</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(sfc, '/src/ScriptAst.vue', { format: false })

      // Shadowed parameter & inner const keep `.value`
      expect(res.js).toContain('(option) => option.value')
      expect(res.js).toContain('return option.value')

      // Execute generated JS and verify return values AND DOM updates!
      const outEl = { textContent: '', listeners: new Map<string, () => void>() }
      const makeBtn = () => ({
        fn: null as (() => unknown) | null,
        addEventListener(_e: string, cb: () => unknown) {
          this.fn = cb
        },
      })
      const bReset = makeBtn()
      const bBump = makeBtn()
      const bDeep = makeBtn()
      const byRef: Record<string, unknown> = {
        '[data-ref="out"]': outEl,
        '[data-ref="bReset"]': bReset,
        '[data-ref="bBump"]': bBump,
        '[data-ref="bDeep"]': bDeep,
      }
      const stripped = res.js.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
      const rKeys = Object.keys(reactivityRuntime)
      const rVals = rKeys.map((k) => (reactivityRuntime as unknown as Record<string, unknown>)[k])
      const probe = new Function(
        'document',
        ...rKeys,
        `${stripped}\nreturn { reset, bump, setAndReturn, pickShadowed }`,
      )({ querySelector: (s: string) => byRef[s] ?? null }, ...rVals) as {
        reset: () => number
        bump: () => number
        setAndReturn: (v: number) => number
        pickShadowed: (list: Array<{ value: string }>) => string
      }

      expect(outEl.textContent).toBe('3|root|Alice|0|a|1|1')
      expect(probe.reset()).toBe(0)
      expect(outEl.textContent).toBe('0|root|Alice|0|a|1|1')
      expect(probe.bump()).toBe(1)
      expect(outEl.textContent).toBe('1|root|Alice|0|a|1|1')
      expect(probe.setAndReturn(42)).toBe(42)
      expect(outEl.textContent).toBe('42|root|Alice|0|a|1|1')
      expect(probe.pickShadowed([{ value: 'x' }, { value: 'y' }])).toBe('x,y:inner')

      bDeep.fn!()
      expect(outEl.textContent).toBe('42|root|Bob|1|z|2|9')
    }
  })

  it('fixes Signal mode {{ objRef.value }} & {{ fnRef(5) }} and 0B Vue 3.4 :disabled shorthand inside dynamic v-if', async () => {
    const signalSfc = `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const objRef = ref({ value: 'opt-alpha' })
const fnRef = ref((n: number) => n * 4)
watch(objRef, () => {})
function upgrade() {
  objRef.value = { value: 'opt-beta' }
  fnRef.value = (n: number) => n * 10
}
</script>
<template>
  <span ref="out">{{ [objRef.value, fnRef(5)].join(':') }}</span>
  <button ref="btn" @click="upgrade">Go</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(signalSfc, '/src/SignalUnwrap.vue', { format: false })
      expect(res.js).toContain('unref(objRef).value')
      expect(res.js).toContain('unref(fnRef)(5)')

      const stripped = res.js.replace(/^import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
      const out = { textContent: '' }
      let onClick: (() => void) | null = null
      const btn = {
        addEventListener(_e: string, fn: () => void) {
          onClick = fn
        },
      }
      const doc = {
        querySelector: (s: string) =>
          s === '[data-ref="out"]' ? out : s === '[data-ref="btn"]' ? btn : null,
      }
      const keys = Object.keys(reactivityRuntime)
      const vals = keys.map((k) => (reactivityRuntime as unknown as Record<string, unknown>)[k])
      new Function('document', ...keys, stripped)(doc, ...vals)

      expect(out.textContent).toBe('opt-alpha:20')
      onClick!()
      expect(out.textContent).toBe('opt-beta:50')
    }

    // 0 B mode Vue 3.4 `:disabled` shorthand inside dynamic v-if
    const shorthandSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const disabled = ref(false)
function lock() {
  disabled.value = true
}
</script>
<template>
  <div v-if="show">
    <button :disabled>Submit</button>
  </div>
  <button @click="lock">Lock</button>
</template>`

    for (const compile of [compileSfc, compileSfcBrowser]) {
      const res = await compile(shorthandSfc, '/src/ShorthandDyn.vue', { format: false })
      expect(res.js).toMatch(/function updateDisabled\(\) \{\s*patchIf1\(0,\s*0\)\s*\}/)
    }
  })
})
