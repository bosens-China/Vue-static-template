import { describe, expect, it } from 'vitest'
import { compileSfc } from '../../src/index.js'
import { compileSfcBrowser } from '../../src/browser.js'
import { compileStylesWithMatcher, scopeCss } from '../../src/sfc/style.js'
import {
  elementMatchesScopedCss,
  shouldScopeTemplateElement,
  type ElementMatchInput,
} from '../../src/utils/css-match.js'
import { NODE_TYPES, type TemplateElementNode } from '../../src/sfc/parse.js'

function makeEl(
  tag: string,
  opts: Partial<{
    classes: string[]
    id: string | null
    attrs: string[]
    hasDynamicClass: boolean
    hasDynamicId: boolean
    hasDynamicAttr: boolean
  }> = {},
): ElementMatchInput {
  const classes = new Set(opts.classes ?? [])
  const attrNames = new Set((opts.attrs ?? []).map((a) => a.toLowerCase()))
  if (classes.size > 0) attrNames.add('class')
  if (opts.id) attrNames.add('id')
  return {
    tag,
    classes,
    id: opts.id ?? null,
    attrNames,
    hasDynamicClass: opts.hasDynamicClass ?? false,
    hasDynamicId: opts.hasDynamicId ?? false,
    hasDynamicAttr: opts.hasDynamicAttr ?? false,
  }
}

describe('modern CSS scoping and css-select subject matching', () => {
  it('scopes and accurately prunes :is(), :where(), :not(), and :has() selectors', () => {
    const scope = 'data-v-mod'

    const isRes = compileStylesWithMatcher(
      [{ content: ':is(h2, h3) { font-weight: 700; }', scoped: true }],
      scope,
    )
    expect(isRes.css).toBe('[data-v-mod]:is(h2, h3) { font-weight: 700; }')
    expect(isRes.scopedMatcher?.matchAll).toBe(false)
    expect(elementMatchesScopedCss(isRes.scopedMatcher, makeEl('h2'))).toBe(true)
    expect(elementMatchesScopedCss(isRes.scopedMatcher, makeEl('h3'))).toBe(true)
    expect(elementMatchesScopedCss(isRes.scopedMatcher, makeEl('p'))).toBe(false)

    const whereRes = compileStylesWithMatcher(
      [{ content: ':where(.btn, .link) { cursor: pointer; }', scoped: true }],
      scope,
    )
    expect(whereRes.css).toBe('[data-v-mod]:where(.btn, .link) { cursor: pointer; }')
    expect(
      elementMatchesScopedCss(whereRes.scopedMatcher, makeEl('button', { classes: ['btn'] })),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(whereRes.scopedMatcher, makeEl('a', { classes: ['link'] })),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(whereRes.scopedMatcher, makeEl('div', { classes: ['plain'] })),
    ).toBe(false)
    expect(
      elementMatchesScopedCss(whereRes.scopedMatcher, makeEl('span', { hasDynamicClass: true })),
    ).toBe(true)

    const hasRes = compileStylesWithMatcher(
      [{ content: '.card:has(> img) { display: grid; }', scoped: true }],
      scope,
    )
    expect(hasRes.css).toBe('.card[data-v-mod]:has(> img) { display: grid; }')
    expect(hasRes.scopedMatcher?.matchAll).toBe(false)
    expect(
      elementMatchesScopedCss(hasRes.scopedMatcher, makeEl('div', { classes: ['card'] })),
    ).toBe(true)
    expect(elementMatchesScopedCss(hasRes.scopedMatcher, makeEl('p', { classes: ['plain'] }))).toBe(
      false,
    )

    const bareHasRes = compileStylesWithMatcher(
      [{ content: ':has(> img) { overflow: hidden; }', scoped: true }],
      scope,
    )
    expect(bareHasRes.css).toBe('[data-v-mod]:has(> img) { overflow: hidden; }')
    expect(bareHasRes.scopedMatcher?.matchAll).toBe(true)

    const notRes = compileStylesWithMatcher(
      [{ content: 'button:not(.ghost):not(:hover):not([disabled]) { opacity: 1; }', scoped: true }],
      scope,
    )
    expect(notRes.css).toBe(
      'button[data-v-mod]:not(.ghost):not(:hover):not([disabled]) { opacity: 1; }',
    )
    expect(elementMatchesScopedCss(notRes.scopedMatcher, makeEl('button'))).toBe(true)
    expect(
      elementMatchesScopedCss(notRes.scopedMatcher, makeEl('button', { classes: ['ghost'] })),
    ).toBe(false)
    expect(
      elementMatchesScopedCss(notRes.scopedMatcher, makeEl('button', { attrs: ['disabled'] })),
    ).toBe(false)
    expect(
      elementMatchesScopedCss(
        notRes.scopedMatcher,
        makeEl('button', { classes: ['ghost'], hasDynamicClass: true }),
      ),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(
        notRes.scopedMatcher,
        makeEl('button', { attrs: ['disabled'], hasDynamicAttr: true }),
      ),
    ).toBe(true)
    expect(elementMatchesScopedCss(notRes.scopedMatcher, makeEl('div'))).toBe(false)

    const notAttrValRes = compileStylesWithMatcher(
      [{ content: 'button:not([data-state="closed"]) { display: flex; }', scoped: true }],
      scope,
    )
    expect(
      elementMatchesScopedCss(
        notAttrValRes.scopedMatcher,
        makeEl('button', { attrs: ['data-state'] }),
      ),
    ).toBe(true)
  })

  it('handles nested :deep(), comma :deep(), inline :global(), and attribute colons', () => {
    const scope = 'data-v-adv'
    expect(scopeCss('.wrap :deep(.inner :deep(.leaf)) { color: red; }', scope, false)).toBe(
      '.wrap[data-v-adv] .inner .leaf { color: red; }',
    )
    expect(scopeCss('.wrap :deep(.a, .b):hover { color: blue; }', scope, false)).toBe(
      '.wrap[data-v-adv] .a:hover, .wrap[data-v-adv] .b:hover { color: blue; }',
    )
    expect(scopeCss(':global(.is-dark).card { background: #111; }', scope, false)).toBe(
      '.is-dark.card[data-v-adv] { background: #111; }',
    )
    expect(scopeCss(':global(.a, .b) .card { border: 1px solid; }', scope, false)).toBe(
      '.a .card[data-v-adv], .b .card[data-v-adv] { border: 1px solid; }',
    )

    const attrRes = compileStylesWithMatcher(
      [{ content: '[data-attr="a:b"]:hover { color: green; }', scoped: true }],
      scope,
    )
    expect(attrRes.css).toBe('[data-attr="a:b"][data-v-adv]:hover { color: green; }')
    expect(
      elementMatchesScopedCss(attrRes.scopedMatcher, makeEl('div', { attrs: ['data-attr'] })),
    ).toBe(true)
    expect(elementMatchesScopedCss(attrRes.scopedMatcher, makeEl('div'))).toBe(false)
  })

  it('supports CSS Nesting (&), @layer, @container, and keeps @keyframes/@property unscoped', () => {
    const scope = 'data-v-nest'
    const css = `
@layer reset, components;
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@property --accent {
  syntax: "<color>";
  inherits: true;
  initial-value: #3b82f6;
}
@layer components {
  .card {
    animation: fadeIn 0.2s ease;
    &:hover { color: var(--accent); }
    &.active { font-weight: 700; }
    & > .title { font-size: 18px; }
    @media (min-width: 640px) {
      &:focus { outline: none; }
      h3 { margin: 0; }
    }
  }
}
@container sidebar (min-width: 320px) {
  .tile { display: grid; }
}
`.trim()

    const res = compileStylesWithMatcher([{ content: css, scoped: true }], scope)
    expect(res.css).toContain('@layer reset, components;')
    expect(res.css).toContain('@keyframes fadeIn {')
    expect(res.css).toContain('from { opacity: 0; }')
    expect(res.css).toContain('to { opacity: 1; }')
    expect(res.css).toContain('@property --accent {')
    expect(res.css).toContain('.card[data-v-nest] {')
    expect(res.css).toContain('&:hover { color: var(--accent); }')
    expect(res.css).toContain('&.active { font-weight: 700; }')
    expect(res.css).toContain('& > .title[data-v-nest] { font-size: 18px; }')
    expect(res.css).toContain('&:focus { outline: none; }')
    expect(res.css).toContain('h3[data-v-nest] { margin: 0; }')
    expect(res.css).toContain('@container sidebar (min-width: 320px) {')
    expect(res.css).toContain('.tile[data-v-nest] { display: grid; }')

    expect(res.scopedMatcher?.matchAll).toBe(false)
    expect(elementMatchesScopedCss(res.scopedMatcher, makeEl('div', { classes: ['card'] }))).toBe(
      true,
    )
    expect(elementMatchesScopedCss(res.scopedMatcher, makeEl('span', { classes: ['title'] }))).toBe(
      true,
    )
    expect(elementMatchesScopedCss(res.scopedMatcher, makeEl('h3'))).toBe(true)
    expect(elementMatchesScopedCss(res.scopedMatcher, makeEl('div', { classes: ['tile'] }))).toBe(
      true,
    )
    expect(elementMatchesScopedCss(res.scopedMatcher, makeEl('p', { classes: ['plain'] }))).toBe(
      false,
    )
  })

  it('produces identical modern CSS scoping and data-v pruning in Node and Browser runtimes', async () => {
    const sfc = `
<script setup lang="ts">
const active = ref(false)
</script>
<template>
  <section class="panel" data-attr="a:b">
    <h2>Heading</h2>
    <p class="plain">Unstyled</p>
    <article class="card">
      <img src="/cover.png" alt="cover" />
      <span class="note">Note</span>
    </article>
    <button :class="{ active }">Action</button>
  </section>
</template>
<style scoped>
@layer components {
  .panel[data-attr="a:b"] {
    padding: 16px;
    &:hover { border-color: blue; }
  }
  :is(h2, h3) { font-weight: 700; }
  :where(.card:has(> img)) { display: grid; }
  button.active { color: green; }
  .panel :deep(.external) { opacity: 0.5; }
  :global(.dark) .note:not(.muted) { color: #fff; }
}
@container (min-width: 400px) {
  .panel { gap: 12px; }
}
</style>
`
    const [nodeRes, browserRes] = await Promise.all([
      compileSfc(sfc, '/src/components/ModernPanel.vue'),
      compileSfcBrowser(sfc, '/src/components/ModernPanel.vue'),
    ])

    expect(nodeRes.html).toBe(browserRes.html)
    expect(nodeRes.css).toBe(browserRes.css)

    expect(nodeRes.html).toContain('<section data-attr="a:b" class="panel" data-v-modern-panel>')
    expect(nodeRes.html).toContain('<h2 data-v-modern-panel>Heading</h2>')
    expect(nodeRes.html).toContain('<p class="plain">Unstyled</p>')
    expect(nodeRes.html).toContain('<article class="card" data-v-modern-panel>')
    expect(nodeRes.html).toContain('<img src="/cover.png" alt="cover">')
    expect(nodeRes.html).toContain('<span class="note" data-v-modern-panel>Note</span>')
    expect(nodeRes.html).toContain('data-v-modern-panel>Action</button>')

    expect(nodeRes.css).toContain('.panel[data-attr="a:b"][data-v-modern-panel]')
    expect(nodeRes.css).toContain('[data-v-modern-panel]:is(h2, h3)')
    expect(nodeRes.css).toContain('[data-v-modern-panel]:where(.card:has(> img))')
    expect(nodeRes.css).toContain('button.active[data-v-modern-panel]')
    expect(nodeRes.css).toContain('.panel[data-v-modern-panel] .external')
    expect(nodeRes.css).toContain('.dark .note[data-v-modern-panel]:not(.muted)')
  })

  it('keeps [class...], [id...], :not([id]), and dynamic :[attrName] bindings sound against pruning', () => {
    const scope = 'data-v-dyn'

    const classAttr = compileStylesWithMatcher(
      [{ content: 'button[class^="btn-"] { font-weight: 600; }', scoped: true }],
      scope,
    )
    expect(
      elementMatchesScopedCss(classAttr.scopedMatcher, makeEl('button', { hasDynamicClass: true })),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(classAttr.scopedMatcher, makeEl('div', { hasDynamicClass: true })),
    ).toBe(false)
    expect(elementMatchesScopedCss(classAttr.scopedMatcher, makeEl('button'))).toBe(false)

    const idAttr = compileStylesWithMatcher(
      [{ content: 'span[id^="item-"] { color: teal; }', scoped: true }],
      scope,
    )
    expect(
      elementMatchesScopedCss(idAttr.scopedMatcher, makeEl('span', { hasDynamicId: true })),
    ).toBe(true)
    expect(
      elementMatchesScopedCss(idAttr.scopedMatcher, makeEl('div', { hasDynamicId: true })),
    ).toBe(false)
    expect(elementMatchesScopedCss(idAttr.scopedMatcher, makeEl('span'))).toBe(false)

    const notId = compileStylesWithMatcher(
      [{ content: 'button:not([id]) { border: 0; }', scoped: true }],
      scope,
    )
    expect(elementMatchesScopedCss(notId.scopedMatcher, makeEl('button', { id: 'a' }))).toBe(false)
    expect(
      elementMatchesScopedCss(
        notId.scopedMatcher,
        makeEl('button', { id: 'a', hasDynamicId: true }),
      ),
    ).toBe(true)

    const clsOnly = compileStylesWithMatcher(
      [{ content: '.cls { display: block; }', scoped: true }],
      scope,
    )
    const dummyLoc = {
      start: { offset: 0, line: 1, column: 1 },
      end: { offset: 0, line: 1, column: 1 },
      source: '',
    }
    const dynamicArgEl: TemplateElementNode = {
      type: NODE_TYPES.ELEMENT,
      tag: 'div',
      tagType: 0,
      props: [
        {
          type: NODE_TYPES.DIRECTIVE,
          name: 'bind',
          arg: {
            type: NODE_TYPES.SIMPLE_EXPRESSION,
            content: 'dynAttr',
            isStatic: false,
            loc: dummyLoc,
          },
          exp: {
            type: NODE_TYPES.SIMPLE_EXPRESSION,
            content: 'val',
            isStatic: false,
            loc: dummyLoc,
          },
          modifiers: [],
          loc: dummyLoc,
        },
      ],
      children: [],
      isSelfClosing: false,
      loc: dummyLoc,
    }
    expect(shouldScopeTemplateElement(dynamicArgEl, clsOnly.scopedMatcher)).toBe(true)
  })
})
