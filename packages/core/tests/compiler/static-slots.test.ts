import { describe, expect, it } from 'vitest'
import { checkSfc, compilePage, generateVirtualTsForSfc, nodeRuntime } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

describe('compile-time static $slots.<name> evaluation & dead-branch pruning', () => {
  it('evaluates $slots.<name> per call site, prunes empty wrappers, and keeps 0 B JS', async () => {
    const cardSfc = `<script setup lang="ts">
const { title = '' } = defineProps<{ title?: string }>()
</script>
<template>
  <section class="card">
    <div v-if="$slots.cover" class="card-cover"><slot name="cover" /></div>
    <header v-if="title || $slots.header" class="card-header">
      <slot name="header"><h3>{{ title }}</h3></slot>
    </header>
    <div class="card-body"><slot>Fallback body</slot></div>
    <footer v-if="$slots.footer" class="card-footer"><slot name="footer" /></footer>
  </section>
</template>`

    const pageSfc = `<script setup lang="ts">
import Card from '../components/Card.vue'
</script>
<template>
  <div id="minimal"><Card><p>Body only</p></Card></div>
  <div id="titled"><Card title="Hello"><p>With title</p></Card></div>
  <div id="full">
    <Card>
      <template #cover><img src="/c.png" alt="c" /></template>
      <template #header><span>Custom Header</span></template>
      <p>Main</p>
      <template #footer><a href="/more">More</a></template>
    </Card>
  </div>
</template>`

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Card.vue': cardSfc,
        '/src/pages/index.vue': pageSfc,
      }),
      runtime: nodeRuntime,
      format: false,
    })

    expect(res.scripts).toEqual([])
    expect(res.npmImports).toEqual([])
    const minMatch = /<div id="minimal">([\s\S]*?)<\/div><div id="titled">/.exec(res.html)
    expect(minMatch?.[1]).not.toContain('card-cover')
    expect(minMatch?.[1]).not.toContain('card-header')
    expect(minMatch?.[1]).not.toContain('card-footer')
    expect(minMatch?.[1]).toContain('<p>Body only</p>')

    const titledMatch = /<div id="titled">([\s\S]*?)<\/div><div id="full">/.exec(res.html)
    expect(titledMatch?.[1]).not.toContain('card-cover')
    expect(titledMatch?.[1]).toContain('card-header')
    expect(titledMatch?.[1]).toContain('<h3>Hello</h3>')
    expect(titledMatch?.[1]).not.toContain('card-footer')

    const fullMatch = /<div id="full">([\s\S]*)$/.exec(res.html)
    expect(fullMatch?.[1]).toContain('card-cover')
    expect(fullMatch?.[1]).toContain('Custom Header')
    expect(fullMatch?.[1]).toContain('card-footer')
  })

  it('treats whitespace-only and comment-only slots as absent and renders fallback content', async () => {
    const boxSfc = `<template>
  <div class="box">
    <div v-if="$slots.header" class="box-header"><slot name="header" /></div>
    <div v-if="$slots.default" class="has-default">YES</div>
    <slot name="badge"><span>Default Badge</span></slot>
    <slot><span>Default Body</span></slot>
  </div>
</template>`

    const pageSfc = `<script setup lang="ts">
import Box from '../components/Box.vue'
</script>
<template>
  <Box>
    <!-- only a comment -->
    <template #header>   <!-- empty header -->   </template>
    <template #badge>   </template>
  </Box>
</template>`

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Box.vue': boxSfc,
        '/src/pages/index.vue': pageSfc,
      }),
      runtime: nodeRuntime,
      format: false,
    })

    expect(res.html).not.toContain('box-header')
    expect(res.html).not.toContain('has-default')
    expect(res.html).toContain('Default Badge')
    expect(res.html).toContain('Default Body')
  })

  it('supports static v-if slot forwarding on <template #name> and preserves lexical $slots in nested slots', async () => {
    const innerSfc = `<template>
  <article>
    <header v-if="$slots.header" class="inner-header"><slot name="header" /></header>
    <main><slot /></main>
  </article>
</template>`

    const outerSfc = `<script setup lang="ts">
import Inner from './Inner.vue'
</script>
<template>
  <Inner>
    <template v-if="$slots.title" #header><slot name="title" /></template>
    <slot />
  </Inner>
</template>`

    const pageSfc = `<script setup lang="ts">
import Outer from '../components/Outer.vue'
</script>
<template>
  <div id="no-title"><Outer><p>A</p></Outer></div>
  <div id="with-title"><Outer><template #title><h1>T</h1></template><p>B</p></Outer></div>
</template>`

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver: createMemoryResolver({
        '/src/components/Inner.vue': innerSfc,
        '/src/components/Outer.vue': outerSfc,
        '/src/pages/index.vue': pageSfc,
      }),
      runtime: nodeRuntime,
      format: false,
    })

    expect(res.scripts).toEqual([])
    const noTitle = /<div id="no-title">([\s\S]*?)<\/div><div id="with-title">/.exec(res.html)?.[1]
    const withTitle = /<div id="with-title">([\s\S]*)$/.exec(res.html)?.[1]
    expect(noTitle).not.toContain('inner-header')
    expect(withTitle).toContain('inner-header')
    expect(withTitle).toContain('<h1>T</h1>')
  })

  it('prunes dead interactive branches gated by $slots to 0 B JS and supports mixed reactive + $slots expressions', async () => {
    const panelSfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <div class="panel">
    <button v-if="$slots.extra" class="btn" @click="toggle">Toggle</button>
    <div v-if="open && $slots.extra" class="extra-flag">EXTRA_OPEN</div>
    <div v-if="$slots.extra" v-show="open" class="extra"><slot name="extra" /></div>
    <div class="body"><slot /></div>
  </div>
</template>`

    const staticPage = `<script setup lang="ts">
import Panel from '../components/Panel.vue'
</script>
<template><Panel><p>Pure static</p></Panel></template>`

    const staticRes = await compilePage({
      entryFile: '/src/pages/static.vue',
      resolver: createMemoryResolver({
        '/src/components/Panel.vue': panelSfc,
        '/src/pages/static.vue': staticPage,
      }),
      runtime: nodeRuntime,
      format: false,
    })
    expect(staticRes.scripts).toEqual([])
    expect(staticRes.html).not.toContain('class="btn"')
    expect(staticRes.html).not.toContain('class="extra"')
    expect(staticRes.html).not.toContain('class="extra-flag"')

    const livePage = `<script setup lang="ts">
import Panel from '../components/Panel.vue'
</script>
<template><Panel><p>Main</p><template #extra><span>Secret</span></template></Panel></template>`

    const { doc } = await mountCompiledPage({
      '/src/components/Panel.vue': panelSfc,
      '/src/pages/index.vue': livePage,
    })
    expect(doc.querySelector('.extra-flag')).toBeNull()
    expect(doc.querySelector('.extra')?.textContent).toBe('Secret')
    doc.querySelector('.btn')!.click()
    expect(doc.querySelector('.extra-flag')?.textContent).toBe('EXTRA_OPEN')
  })

  it('prunes $slots branches inside stateless components inlined into reactive v-for blocks', async () => {
    const itemCardSfc = `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template>
  <div class="item-card">
    <span v-if="$slots.icon" class="item-icon"><slot name="icon" /></span>
    <span class="item-label">{{ label }}</span>
  </div>
</template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import ItemCard from '../components/ItemCard.vue'
const rows = ref(['Alpha', 'Beta'])
function addRow() {
  rows.value = [...rows.value, 'Gamma']
}
</script>
<template>
  <button class="add" @click="addRow">Add</button>
  <div class="plain"><ItemCard v-for="r in rows" :key="r" :label="r" /></div>
  <div class="with-icon">
    <ItemCard v-for="r in rows" :key="r" :label="r"><template #icon>*</template></ItemCard>
  </div>
</template>`

    const { doc } = await mountCompiledPage({
      '/src/components/ItemCard.vue': itemCardSfc,
      '/src/pages/index.vue': pageSfc,
    })

    expect(doc.querySelectorAll('.plain .item-icon').length).toBe(0)
    expect(doc.querySelectorAll('.with-icon .item-icon').length).toBe(2)
    doc.querySelector('.add')!.click()
    expect(doc.querySelectorAll('.plain .item-card').length).toBe(3)
    expect(doc.querySelectorAll('.plain .item-icon').length).toBe(0)
    expect(doc.querySelectorAll('.with-icon .item-icon').length).toBe(3)
  })

  it('rejects reactive v-if on <template #slot> and direct $slots.foo() calls', async () => {
    const childSfc = `<template><div><slot name="header" /></div></template>`
    const badPage = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import Child from '../components/Child.vue'
const show = ref(true)
</script>
<template><Child><template v-if="show" #header>Hi</template></Child></template>`

    await expect(
      compilePage({
        entryFile: '/src/pages/index.vue',
        resolver: createMemoryResolver({
          '/src/components/Child.vue': childSfc,
          '/src/pages/index.vue': badPage,
        }),
        runtime: nodeRuntime,
      }),
    ).rejects.toThrow(/STATIC_EVAL_ERROR/)

    expect(
      checkSfc(`<template><div v-if="$slots.header()">x</div></template>`).errors.map(
        (e) => e.code,
      ),
    ).toContain('STATIC_EVAL_ERROR')
    expect(
      checkSfc(`<template><div v-if="$slots.header"><slot name="header" /></div></template>`).ok,
    ).toBe(true)
  })

  it('emits typed $slots bindings in virtual TS for TS 7.1 Content Mapper with and without defineSlots', () => {
    const withoutDefineSlots = generateVirtualTsForSfc(
      `<script setup lang="ts">
const { title = '' } = defineProps<{ title?: string }>()
</script>
<template>
  <header v-if="title || $slots.header"><slot name="header" /></header>
</template>`,
      '/src/Card.vue',
    )
    expect(withoutDefineSlots.code).toContain(
      'const $slots: Record<string, boolean | undefined> = {};',
    )

    const withDefineSlots = generateVirtualTsForSfc(
      `<script setup lang="ts">
defineSlots<{ header?: () => unknown; default: () => unknown }>()
</script>
<template>
  <header v-if="$slots.header"><slot name="header" /></header>
  <main v-if="$slots.default"><slot /></main>
</template>`,
      '/src/TypedCard.vue',
    )
    expect(withDefineSlots.code).toContain(
      'const $slots: Partial<Record<keyof ({ header?: () => unknown; default: () => unknown }), true>> = {};',
    )
  })
})
