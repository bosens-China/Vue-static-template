import { describe, expect, it } from 'vitest'
import {
  buildBrowserHrefBindingLine,
  buildBrowserHrefHelperWithPrefixParam,
} from '../../src/compiler/routing/href.js'
import { collectNarrowedUsePageAccess } from '../../src/compiler/routing/page-narrow.js'
import type { AnalyzedScript } from '../../src/sfc/analyze-script.js'
import type { ParsedSfc } from '../../src/sfc/parse.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

/** Root page passing a reactive `n` prop into `components/C.vue`. */
function withParent(child: string): Record<string, string> {
  return {
    '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import C from '../components/C.vue'
const n = ref(1)
function inc() {
  n.value++
}
</script>
<template><C :n="n" /><button class="inc" @click="inc">+</button></template>`,
    '/src/components/C.vue': child,
  }
}

function componentJs(app: Awaited<ReturnType<typeof mountCompiledPage>>): string {
  return app.pageResult.scripts.find((s) => s.fileName.startsWith('assets/js/components/'))!.code
}

describe('non-root href() binds the runtime rootPrefix inside init (S1)', () => {
  it('erase tier: event handler calling href() resolves against the init rootPrefix', async () => {
    const app = await mountCompiledPage({
      '/src/pages/index.vue': `<script setup lang="ts">
import C from '../components/C.vue'
</script>
<template><C /></template>`,
      '/src/components/C.vue': `<script setup lang="ts">
import { ref, href } from '@vue-static-template/core'
const out = ref('')
function go() {
  out.value = href('/docs')
}
</script>
<template><button class="go" @click="go">{{ out }}</button></template>`,
    })
    const js = componentJs(app)
    expect(js).not.toContain('@vue-static-template/core/reactivity')
    expect(js.indexOf('export function initC')).toBeLessThan(js.indexOf('const href ='))
    app.doc.querySelector('.go')!.click()
    expect(app.doc.querySelector('.go')!.textContent).toBe('./docs.html')
  })

  it('signal prop-box tier: href() reads rootPrefix after the __props preamble', async () => {
    const app = await mountCompiledPage(
      withParent(`<script setup lang="ts">
import { ref, href, watchEffect } from '@vue-static-template/core'
const { n } = defineProps<{ n: number }>()
const out = ref('')
watchEffect(() => {
  out.value = href('/blog/[slug]', { slug: 'p' + n })
})
</script>
<template><p class="out">{{ out }}</p></template>`),
    )
    const js = componentJs(app)
    expect(js).toContain('__props')
    expect(js.indexOf('} = __props')).toBeLessThan(js.indexOf('const href ='))
    await flush()
    expect(app.doc.querySelector('.out')!.textContent).toBe('./blog/p1.html')
    app.doc.querySelector('.inc')!.click()
    await flush()
    expect(app.doc.querySelector('.out')!.textContent).toBe('./blog/p2.html')
  })

  it('module-level helper normalizes any runtime prefix passed per instance', () => {
    const code = `${buildBrowserHrefHelperWithPrefixParam('__href', { cleanUrls: false })}
const make = (rootPrefix) => { ${buildBrowserHrefBindingLine('__href', 'rootPrefix')}; return href }
return make`
    const make = new Function(code)() as (
      rp: string,
    ) => (t: string, p?: Record<string, string>) => string
    expect(make('../')('/docs')).toBe('../docs.html')
    expect(make('/base')('/blog/[slug]', { slug: 'x' })).toBe('/base/blog/x.html')
    expect(make('./')('/')).toBe('./index.html')
  })
})

describe('signal prop-box rootPrefix chunks run after the preamble (S2)', () => {
  const cases: Array<[string, string, string]> = [
    [
      'rootPrefix alias const',
      `const page = usePage()
const base = page.rootPrefix`,
      'base + n',
    ],
    ['narrowed usePage() literal', `const page = usePage()`, 'page.rootPrefix + page.pathname + n'],
    [
      'alias named rootPrefix with derived const',
      `const page = usePage()
const rootPrefix = page.rootPrefix
const url = rootPrefix + 'a.json'`,
      'url + n',
    ],
  ]
  const expected: Record<string, [string, string]> = {
    'rootPrefix alias const': ['./1', './2'],
    'narrowed usePage() literal': ['.//1', './/2'],
    'alias named rootPrefix with derived const': ['./a.json1', './a.json2'],
  }

  for (const [label, decls, expr] of cases) {
    it(label, async () => {
      const app = await mountCompiledPage(
        withParent(`<script setup lang="ts">
import { ref, usePage, watchEffect } from '@vue-static-template/core'
const { n } = defineProps<{ n: number }>()
${decls}
const out = ref('')
watchEffect(() => {
  out.value = ${expr}
})
</script>
<template><p class="out">{{ out }}</p></template>`),
      )
      expect(componentJs(app)).toContain('__props')
      const [before, after] = expected[label]!
      await flush()
      expect(app.doc.querySelector('.out')!.textContent).toBe(before)
      app.doc.querySelector('.inc')!.click()
      await flush()
      expect(app.doc.querySelector('.out')!.textContent).toBe(after)
    })
  }
})

describe('usePage() narrowing fallback', () => {
  it('disqualifies `$`-prefixed page bindings mentioned in unparsable snippets', () => {
    const sfc = { scriptAst: undefined } as unknown as ParsedSfc
    const analyzed = {
      usePageDecls: [{ patternSrc: '$page', boundNames: ['$page'] }],
      browserStatementIndices: new Set<number>(),
    } as unknown as AnalyzedScript
    const narrowed = collectNarrowedUsePageAccess({
      sfc,
      analyzed,
      browserReferencedIds: new Set(['$page']),
      extraExprSources: ['$page.pathname', 'send($page) +'],
    })
    expect(narrowed.has('$page')).toBe(false)
  })
})
