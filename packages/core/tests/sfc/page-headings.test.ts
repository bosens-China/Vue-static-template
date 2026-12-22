import { describe, expect, it } from 'vitest'
import { compilePage, nodeRuntime, VueStaticCompileError } from '../../src/index.js'
import { suggestComposableName } from '../../src/diagnostics/composable-hint.js'
import { createMemoryResolver } from '../helpers.js'

const headings = [
  { depth: 2, text: 'Intro', id: 'intro' },
  { depth: 3, text: 'Setup <steps>', id: 'setup-steps' },
]

describe('usePage().headings', () => {
  it('renders a table of contents from page.headings in a layout with 0 B client JS', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/post.vue',
      routePath: '/post',
      layouts: ['/src/pages/layout.vue'],
      pageContext: { headings },
      resolver: createMemoryResolver({
        '/src/pages/layout.vue': `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const page = usePage()
</script>
<template>
  <aside>
    <a v-for="h in page.headings" :key="h.id" :href="'#' + h.id" :class="'depth-' + h.depth">{{ h.text }}</a>
  </aside>
  <main><slot /></main>
</template>`,
        '/src/pages/post.vue': `<template><article>body</article></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })

    expect(result.scripts).toEqual([])
    expect(result.html).toContain('href="#intro"')
    expect(result.html).toContain('class="depth-2"')
    expect(result.html).toContain('href="#setup-steps"')
    expect(result.html).toContain('Setup &lt;steps&gt;')
  })

  it('defaults page.headings to an empty list for pages without headings', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/pages/index.vue': `<script setup lang="ts">
import { usePage } from '@vue-static-template/core'
const page = usePage()
</script>
<template><p>{{ page.headings.length }}</p></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })
    expect(result.html).toContain('<p>0</p>')
  })

  it('keeps page.headings in narrowed browser output only when a handler reads it', async () => {
    const result = await compilePage({
      entryFile: '/src/pages/index.vue',
      pageContext: { headings },
      resolver: createMemoryResolver({
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref, usePage } from '@vue-static-template/core'
const page = usePage()
const count = ref(0)
function inc() { count.value = page.headings.length }
</script>
<template><button @click="inc">{{ count }}</button></template>`,
      }),
      format: false,
      runtime: nodeRuntime,
    })
    const js = result.scripts.map((s) => s.code).join('\n')
    expect(js).toContain('headings')
    expect(js).toContain('"setup-steps"')
    expect(js).not.toContain('pathname')
  })
})

describe('useXxx composable naming diagnostic', () => {
  it('suggests a use-prefixed name and explains why in message and hint', async () => {
    expect(suggestComposableName('createCounter')).toBe('useCounter')
    expect(suggestComposableName('counter')).toBe('useCounter')
    expect(suggestComposableName('useCounter')).toBe('useCounter')

    const baseResolver = createMemoryResolver({
      '/proj/src/pages/index.vue': `<script setup lang="ts">
import { createCounter } from '../helpers/counter'
const state = createCounter()
</script>
<template><p>{{ state.count }}</p></template>`,
      '/proj/src/helpers/counter.ts': `export function createCounter() { return {} }`,
    })
    const { ref } = await import('../../src/index.js')
    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/proj/src/helpers/counter.ts') {
          return { createCounter: () => ({ count: ref(0) }) }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    const err = await compilePage({
      entryFile: '/proj/src/pages/index.vue',
      resolver,
      format: false,
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VueStaticCompileError)
    const diagnostic = (err as VueStaticCompileError).diagnostic
    expect(diagnostic.code).toBe('NON_SERIALIZABLE_STATIC_VALUE')
    expect(diagnostic.message).toMatch(/Rename `createCounter` to `useXxx` \(`\/\^use\[A-Z\]\/`\)/)
    expect(diagnostic.message).toContain('`createCounter` -> `useCounter`')
    expect(diagnostic.hint).toContain('`createCounter` to `useCounter`')
    expect(diagnostic.hint).toMatch(/reactive state.*build time.*across modules/s)
  })
})
