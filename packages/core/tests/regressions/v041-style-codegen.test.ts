import { describe, expect, it } from 'vitest'
import { compilePage, compileSfc } from '../../src/index.js'
import { compilePageBrowser } from '../../src/browser.js'
import { compileStylesWithMatcher, scopeCss } from '../../src/sfc/style.js'
import { elementMatchesScopedCss } from '../../src/utils/css-match.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import { createMemoryResolver } from '../helpers.js'

describe('V041-01: balanced-paren :deep / :global / :slotted CSS scoping', () => {
  it('preserves nested parentheses, quotes, escapes, and brackets inside :deep(...)', () => {
    const scope = 'data-v-doc'
    expect(scopeCss('.box :deep(:not(pre) > code) { color: red; }', scope, false)).toBe(
      '.box[data-v-doc] :not(pre) > code { color: red; }',
    )
    expect(
      scopeCss('.box :deep(.t tbody tr:nth-child(even) td) { background: #eee; }', scope, false),
    ).toBe('.box[data-v-doc] .t tbody tr:nth-child(even) td { background: #eee; }')
    expect(scopeCss('.box :deep(:is(h2, h3):not(.skip) > a) { color: blue; }', scope, false)).toBe(
      '.box[data-v-doc] :is(h2, h3):not(.skip) > a { color: blue; }',
    )
    expect(
      scopeCss('.box :deep(a[title="foo)bar"] > span:not(.x)) { opacity: 1; }', scope, false),
    ).toBe('.box[data-v-doc] a[title="foo)bar"] > span:not(.x) { opacity: 1; }')
    expect(scopeCss('.box :deep([data-expr=a\\)b]) { display: block; }', scope, false)).toBe(
      '.box[data-v-doc] [data-expr=a\\)b] { display: block; }',
    )
    expect(scopeCss('.box :deep(.w-\\(10px\\)) { width: 10px; }', scope, false)).toBe(
      '.box[data-v-doc] .w-\\(10px\\) { width: 10px; }',
    )
  })

  it('handles multiple :deep(...) calls and preserves exact after-suffix spacing', () => {
    const scope = 'data-v-btn'
    expect(scopeCss('.box :deep(.btn):hover { color: red; }', scope, false)).toBe(
      '.box[data-v-btn] .btn:hover { color: red; }',
    )
    expect(scopeCss('.box :deep(.btn)::after { content: ""; }', scope, false)).toBe(
      '.box[data-v-btn] .btn::after { content: ""; }',
    )
    expect(scopeCss('.box :deep(.btn).active[data-open] { color: green; }', scope, false)).toBe(
      '.box[data-v-btn] .btn.active[data-open] { color: green; }',
    )
    expect(scopeCss('.box :deep(.btn) .label { font-weight: 600; }', scope, false)).toBe(
      '.box[data-v-btn] .btn .label { font-weight: 600; }',
    )
    expect(scopeCss('.box > :deep(.btn) > .icon { width: 16px; }', scope, false)).toBe(
      '.box[data-v-btn] > .btn > .icon { width: 16px; }',
    )
    expect(scopeCss('.box :deep(.a) :deep(.b) { margin: 0; }', scope, false)).toBe(
      '.box[data-v-btn] .a .b { margin: 0; }',
    )
    expect(
      scopeCss('.box :deep(.a) > :deep(:not(pre) > code):hover { color: cyan; }', scope, false),
    ).toBe('.box[data-v-btn] .a > :not(pre) > code:hover { color: cyan; }')
    expect(scopeCss('.box :deep(.a):deep(.b) { padding: 0; }', scope, false)).toBe(
      '.box[data-v-btn] .a .b { padding: 0; }',
    )
    expect(scopeCss(':deep(.btn):hover { opacity: 0.8; }', scope, false)).toBe(
      '[data-v-btn] .btn:hover { opacity: 0.8; }',
    )
  })

  it('handles :global(...) with balanced parens in standalone, prefix, suffix, and mixed positions', () => {
    const scope = 'data-v-card'
    expect(scopeCss(':global(.foo) { color: red; }', scope, false)).toBe('.foo { color: red; }')
    expect(scopeCss(':global(:not(.a) > .b) { color: red; }', scope, false)).toBe(
      ':not(.a) > .b { color: red; }',
    )
    expect(scopeCss(':global(.a) .b:not(.c) { color: red; }', scope, false)).toBe(
      '.a .b[data-v-card]:not(.c) { color: red; }',
    )
    expect(scopeCss('.foo :global(.bar) { color: red; }', scope, false)).toBe(
      '.foo[data-v-card] .bar { color: red; }',
    )
    expect(scopeCss('.foo > :global(.bar) { color: red; }', scope, false)).toBe(
      '.foo[data-v-card] > .bar { color: red; }',
    )
    expect(scopeCss('.foo :global(.bar) .baz { color: red; }', scope, false)).toBe(
      '.foo .bar .baz[data-v-card] { color: red; }',
    )
    expect(scopeCss('.foo:global(.bar) { color: red; }', scope, false)).toBe(
      '.foo[data-v-card].bar { color: red; }',
    )
    expect(scopeCss(':global(.a) :global(.b) { color: red; }', scope, false)).toBe(
      '.a .b { color: red; }',
    )
    expect(scopeCss(':global(.a):hover { color: red; }', scope, false)).toBe(
      '.a:hover { color: red; }',
    )
    expect(
      scopeCss(':global(.dark) .box :deep(:not(pre) > code) { color: white; }', scope, false),
    ).toBe('.dark .box[data-v-card] :not(pre) > code { color: white; }')
  })

  it('handles :slotted(...) and nested CSS :deep(...) cleanly with accurate scopedMatcher subjects', () => {
    const scope = 'data-v-slot'
    expect(scopeCss('.box :slotted(p) { margin: 0; }', scope, false)).toBe(
      '.box[data-v-slot] p[data-v-slot-s] { margin: 0; }',
    )
    expect(scopeCss('.box :slotted(:not(.skip) > span):hover { color: red; }', scope, false)).toBe(
      '.box[data-v-slot] :not(.skip) > span[data-v-slot-s]:hover { color: red; }',
    )
    expect(scopeCss(':slotted(.item) { padding: 4px; }', scope, false)).toBe(
      '.item[data-v-slot-s] { padding: 4px; }',
    )
    expect(scopeCss('.box { :deep(:not(pre) > code) { color: red; } }', scope, false)).toBe(
      '.box[data-v-slot] { & :not(pre) > code { color: red; } }',
    )

    const globalOnly = compileStylesWithMatcher(
      [{ content: ':global(.reset) { margin: 0; }', scoped: true }],
      scope,
    )
    expect(globalOnly.scopedMatcher?.matchAll).toBe(false)
    expect(globalOnly.scopedMatcher?.subjects).toEqual([])

    const mixed = compileStylesWithMatcher(
      [{ content: ':global(.dark) .card:not(.plain) { color: #fff; }', scoped: true }],
      scope,
    )
    expect(mixed.css).toBe('.dark .card[data-v-slot]:not(.plain) { color: #fff; }')
    expect(mixed.scopedMatcher?.subjects).toEqual(['.card:not(.plain)'])
    expect(
      elementMatchesScopedCss(mixed.scopedMatcher, {
        tag: 'div',
        classes: new Set(['card']),
        id: null,
        attrNames: new Set(['class']),
        hasDynamicClass: false,
        hasDynamicId: false,
        hasDynamicAttr: false,
      }),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(mixed.scopedMatcher, {
        tag: 'div',
        classes: new Set(['card', 'plain']),
        id: null,
        attrNames: new Set(['class']),
        hasDynamicClass: false,
        hasDynamicId: false,
        hasDynamicAttr: false,
      }),
    ).toBe(false)
  })
})

describe('V041-04: parenthesized expressions before ?? in ref-deps and dynamic-render', () => {
  it('wraps ternary, ||, and && expressions before ?? in direct text, v-html, and v-bind bindings', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(true)
const nick = ref<string | null>(null)
const fallback = ref('Guest')
const flag = ref(false)
const htmlA = ref('')
const htmlB = ref('<b>ok</b>')
const extraAttrs = ref<Record<string, string> | null>(null)
const baseAttrs = ref<Record<string, string>>({ 'data-role': 'card' })
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <section v-bind="extraAttrs || baseAttrs">
    <p class="ternary">{{ open ? nick : 'N/A' }}</p>
    <p class="or">{{ nick || fallback }}</p>
    <p class="and">{{ flag && fallback }}</p>
    <div class="html" v-html="htmlA || htmlB"></div>
    <button @click="toggle">Toggle</button>
  </section>
</template>`,
      '/src/PrecedenceDirect.vue',
      { format: false },
    )

    const parsed = parseScriptAst(res.js)
    expect(parsed.error).toBeNull()

    expect(res.js).toContain("String((unref(open) ? unref(nick) : 'N/A') ?? '')")
    expect(res.js).toContain("String((unref(nick) || unref(fallback)) ?? '')")
    expect(res.js).toContain("String((unref(flag) && unref(fallback)) ?? '')")
    expect(res.js).toContain("String((unref(htmlA) || unref(htmlB)) ?? '')")
    expect(res.js).toContain('Object.entries((unref(extraAttrs) || unref(baseAttrs)) ?? {})')

    const evalTernary = new Function(
      'open',
      'nick',
      "return String((open ? nick : 'N/A') ?? '')",
    ) as (open: boolean, nick: string | null) => string
    expect(evalTernary(true, null)).toBe('')
    expect(evalTernary(false, null)).toBe('N/A')
  })

  it('wraps ternary, ||, and && expressions before ?? inside dynamic v-if and v-for renderers', async () => {
    const res = await compileSfc(
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
const open = ref(true)
const items = ref<Array<{ nick: string | null; html: string; attrs: Record<string, string> | null }>>([
  { nick: null, html: '', attrs: null },
])
const fallbackAttrs = { 'data-fallback': 'yes' }
function toggle() {
  show.value = !show.value
}
</script>
<template>
  <div>
    <ul v-if="show">
      <li v-for="item in items" v-bind="item.attrs || fallbackAttrs">
        <span>{{ open ? item.nick : 'N/A' }}</span>
        <em>{{ item.nick || 'Anonymous' }}</em>
        <div v-html="item.html || '<i>empty</i>'"></div>
      </li>
    </ul>
    <button @click="toggle">Toggle</button>
  </div>
</template>`,
      '/src/PrecedenceDynamic.vue',
      { format: false },
    )

    const parsed = parseScriptAst(res.js)
    expect(parsed.error).toBeNull()

    expect(res.js).toContain("String((unref(open) ? item.nick : 'N/A') ?? '')")
    expect(res.js).toContain("String((item.nick || 'Anonymous') ?? '')")
    expect(res.js).toContain("String((item.html || '<i>empty</i>') ?? '')")
    expect(res.js).toContain('Object.entries((item.attrs || ({"data-fallback":"yes"})) ?? {})')
  })
})

describe('V041-05: pure annotation on computed() declarations in signal-runtime mode', () => {
  it('annotates computed() declarations as pure in both Node and Browser builds while keeping watch()', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/index.vue': `<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
const showBranch = false
const count = ref(1)
const unused = computed(() => count.value * 2)
const typed: { value: string } = computed<string>(() => String(count.value))
const alreadyPure = /*#__PURE__*/ computed(() => count.value + 10)
watch(count, (next) => {
  console.log(next)
})
function inc() {
  count.value++
}
</script>
<template>
  <div>
    <p v-if="showBranch">{{ unused }} {{ alreadyPure }}</p>
    <span>{{ typed }}</span>
    <button @click="inc">Inc</button>
  </div>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        format: false,
      })

      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      const parsed = parseScriptAst(pageJs)
      expect(parsed.error).toBeNull()

      expect(pageJs).toMatch(/const unused\s*=\s*\/\*\s*[#@]__PURE__\s*\*\/\s*computed\(/)
      expect(pageJs).toMatch(/const typed\s*=\s*\/\*\s*[#@]__PURE__\s*\*\/\s*computed\(/)
      expect(pageJs).toMatch(/const alreadyPure\s*=\s*\/\*\s*[#@]__PURE__\s*\*\/\s*computed\(/)
      expect(pageJs).not.toMatch(/__PURE__[\s\S]{0,12}__PURE__/)

      expect(pageJs).toContain('watch(count,')
      expect(pageJs).not.toMatch(/__PURE__\s*\*\/\s*watch\(/)
    }
  })
})
