import { describe, expect, it } from 'vitest'
import { compilePage, createCompilePageCache } from '../../../src/index.js'
import { createMemoryResolver } from '../../helpers.js'

describe('compilePage({ inlineSource })', () => {
  it('resolves relative component imports and layout from the logical entryFile path', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/blog/layout.vue': `<template><article class="post-layout"><slot /></article></template>`,
      '/src/pages/blog/Callout.vue': `<script setup lang="ts">
defineProps<{ title: string }>()
</script>
<template>
  <aside class="callout"><strong>{{ title }}</strong><slot /></aside>
</template>
<style scoped>.callout { border-left: 3px solid currentColor; }</style>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/blog/hello.md',
      inlineSource: `<script setup lang="ts">
import Callout from './Callout.vue'
</script>
<template>
  <h1>Hello</h1>
  <Callout title="Note"><p>Static body</p></Callout>
</template>`,
      layouts: ['/src/pages/blog/layout.vue'],
      resolver,
    })

    expect(res.scripts).toEqual([])
    expect(res.html).toContain('<article class="post-layout">')
    expect(res.html).toContain('<strong>Note</strong>')
    expect(res.html).toContain('<p>Static body</p>')
    expect(res.styles.some((s) => s.code.includes('.callout[data-v-'))).toBe(true)
    expect(res.usedFiles).toContain('/src/pages/blog/Callout.vue')
    expect(res.usedFiles).toContain('/src/pages/blog/layout.vue')
  })

  it('bypasses and does not pollute shared compileCache', async () => {
    const cache = createCompilePageCache()
    const resolver = createMemoryResolver({
      '/src/pages/post.md': '<template><p>disk content</p></template>',
    })

    const first = await compilePage({
      entryFile: '/src/pages/post.md',
      inlineSource: '<template><p>inline A</p></template>',
      resolver,
      compileCache: cache,
    })
    const second = await compilePage({
      entryFile: '/src/pages/post.md',
      inlineSource: '<template><p>inline B</p></template>',
      resolver,
      compileCache: cache,
    })
    const disk = await compilePage({
      entryFile: '/src/pages/post.md',
      resolver,
      compileCache: cache,
    })

    expect(first.html).toContain('inline A')
    expect(second.html).toContain('inline B')
    expect(disk.html).toContain('disk content')
  })
})
