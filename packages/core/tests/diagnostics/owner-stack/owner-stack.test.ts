import { describe, expect, it } from 'vitest'
import {
  VueStaticCompileError,
  compilePage,
  formatCompileDiagnostic,
  type CompileDiagnostic,
} from '../../../src/index.js'
import { attachOwnerStackToDiagnostic } from '../../../src/diagnostics/owner-stack.js'
import { createMemoryResolver } from '../../helpers.js'

describe('compile-time Owner Stack attribution', () => {
  it('attaches ancestor frames with call-site line/column on nested component STATIC_EVAL_ERROR and formats Rendered by:', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Badge.vue': `<script setup lang="ts">
const { label } = defineProps<{ label: string }>()
</script>
<template><span>{{ missingVar.toUpperCase() }} {{ label }}</span></template>`,
      '/src/components/Card.vue': `<script setup lang="ts">
import Badge from './Badge.vue'
</script>
<template>
  <section class="card">
    <Badge label="hi" />
  </section>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Card from '../components/Card.vue'
</script>
<template>
  <main>
    <Card />
  </main>
</template>`,
    })

    let caught: VueStaticCompileError | null = null
    try {
      await compilePage({
        entryFile: '/src/pages/index.vue',
        routePath: '/',
        resolver,
      })
    } catch (err) {
      if (err instanceof VueStaticCompileError) caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = caught!.diagnostic
    expect(diag.code).toBe('STATIC_EVAL_ERROR')
    expect(diag.file).toBe('/src/components/Badge.vue')
    expect(diag.related).toEqual([
      {
        file: '/src/components/Card.vue',
        line: 6,
        column: 5,
        message: 'Card',
      },
      {
        file: '/src/pages/index.vue',
        line: 6,
        column: 5,
        message: 'Index [route "/"]',
      },
    ])

    const formatted = formatCompileDiagnostic(diag)
    expect(formatted).toContain('Rendered by:')
    expect(formatted).toContain('at Card (/src/components/Card.vue:6:5)')
    expect(formatted).toContain('at Index [route "/"] (/src/pages/index.vue:6:5)')
    expect(caught!.message).toContain('Rendered by:')
  })

  it('traces layout -> child component parse/validation errors back to the page route', async () => {
    const resolver = createMemoryResolver({
      '/src/components/BadHeader.vue': `<script setup lang="ts">
import { ref } from 'vue'
const open = ref(false)
</script>
<template><header>{{ open }}</header></template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import BadHeader from '../components/BadHeader.vue'
</script>
<template>
  <div class="shell">
    <BadHeader />
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/blog/post.vue': `<template><article>Hello</article></template>`,
    })

    let caught: VueStaticCompileError | null = null
    try {
      await compilePage({
        entryFile: '/src/pages/blog/post.vue',
        routePath: '/blog/post',
        layouts: ['/src/pages/layout.vue'],
        resolver,
      })
    } catch (err) {
      if (err instanceof VueStaticCompileError) caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const diag = caught!.diagnostic
    expect(diag.code).toBe('UNSUPPORTED_VUE_IMPORT')
    expect(diag.file).toBe('/src/components/BadHeader.vue')
    expect(diag.related).toEqual([
      {
        file: '/src/pages/layout.vue',
        message: 'Layout',
      },
      {
        file: '/src/pages/blog/post.vue',
        message: 'Post [route "/blog/post"]',
      },
    ])
    expect(formatCompileDiagnostic(diag)).toContain(
      'at Layout (/src/pages/layout.vue)\n  at Post [route "/blog/post"] (/src/pages/blog/post.vue)',
    )

    // And template-time error inside layout child carries exact layout call-site line/column
    const evalResolver = createMemoryResolver({
      '/src/components/BrokenHeader.vue': `<template><header>{{ missingHeaderTitle }}</header></template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import BrokenHeader from '../components/BrokenHeader.vue'
</script>
<template>
  <div class="shell">
    <BrokenHeader />
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/blog/post.vue': `<template><article>Hello</article></template>`,
    })
    let evalCaught: VueStaticCompileError | null = null
    try {
      await compilePage({
        entryFile: '/src/pages/blog/post.vue',
        routePath: '/blog/post',
        layouts: ['/src/pages/layout.vue'],
        resolver: evalResolver,
      })
    } catch (err) {
      if (err instanceof VueStaticCompileError) evalCaught = err
    }
    expect(evalCaught).toBeInstanceOf(VueStaticCompileError)
    expect(evalCaught!.diagnostic.related).toEqual([
      {
        file: '/src/pages/layout.vue',
        line: 6,
        column: 5,
        message: 'Layout',
      },
      {
        file: '/src/pages/blog/post.vue',
        message: 'Post [route "/blog/post"]',
      },
    ])
    expect(formatCompileDiagnostic(evalCaught!.diagnostic)).toContain(
      'at Layout (/src/pages/layout.vue:6:5)\n  at Post [route "/blog/post"] (/src/pages/blog/post.vue)',
    )
  })

  it('tracks slotted child errors through the slot host component', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Broken.vue': `<template><p>{{ nope.bar }}</p></template>`,
      '/src/components/Panel.vue': `<template>
  <div class="panel">
    <slot />
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Panel from '../components/Panel.vue'
import Broken from '../components/Broken.vue'
</script>
<template>
  <Panel>
    <Broken />
  </Panel>
</template>`,
    })

    let caught: VueStaticCompileError | null = null
    try {
      await compilePage({
        entryFile: '/src/pages/index.vue',
        routePath: '/slotted',
        resolver,
      })
    } catch (err) {
      if (err instanceof VueStaticCompileError) caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect(caught!.diagnostic.file).toBe('/src/components/Broken.vue')
    expect(caught!.diagnostic.related).toEqual([
      {
        file: '/src/components/Panel.vue',
        line: 3,
        column: 5,
        message: 'Panel',
      },
      {
        file: '/src/pages/index.vue',
        line: 6,
        column: 3,
        message: 'Index [route "/slotted"]',
      },
    ])
  })

  it('omits self-frame on top-level errors and avoids duplicating related frames', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/about.vue': `<template><p>{{ unknownIdent }}</p></template>`,
    })

    let caught: VueStaticCompileError | null = null
    try {
      await compilePage({
        entryFile: '/src/pages/about.vue',
        routePath: '/about',
        resolver,
      })
    } catch (err) {
      if (err instanceof VueStaticCompileError) caught = err
    }

    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect(caught!.diagnostic.related).toBeUndefined()
    expect(formatCompileDiagnostic(caught!.diagnostic)).not.toContain('Rendered by:')

    const base: CompileDiagnostic = {
      code: 'STATIC_EVAL_ERROR',
      file: '/src/components/Leaf.vue',
      message: 'boom',
    }
    const stack = [
      { file: '/src/pages/index.vue', componentName: 'Index', routePath: '/', line: 5, column: 3 },
      { file: '/src/components/Leaf.vue', componentName: 'Leaf' },
    ]
    const once = attachOwnerStackToDiagnostic(base, stack)
    const twice = attachOwnerStackToDiagnostic(once, stack)
    expect(once.related).toHaveLength(1)
    expect(twice).toBe(once)
  })

  it('records deduplicated ownerChains on compiled component scripts (including slot wrappers)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Counter.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const n = ref(0)
function inc() { n.value++ }
</script>
<template><button @click="inc">{{ n }}</button></template>`,
      '/src/components/Panel.vue': `<template><section><slot /></section></template>`,
      '/src/components/Card.vue': `<script setup lang="ts">
import Counter from './Counter.vue'
</script>
<template><div class="card"><Counter /></div></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Card from '../components/Card.vue'
import Panel from '../components/Panel.vue'
import Counter from '../components/Counter.vue'
</script>
<template>
  <main>
    <Card />
    <Panel><Counter /></Panel>
  </main>
</template>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      routePath: '/',
      resolver,
    })
    const counterScript = res.scripts.find((s) => s.fileName === 'assets/js/components/counter.js')
    expect(counterScript).toBeDefined()
    expect(counterScript!.ownerChains).toBeDefined()
    const chainFiles = counterScript!.ownerChains!.map((chain) => chain.map((f) => f.file))
    expect(chainFiles).toEqual([
      ['/src/pages/index.vue', '/src/components/Card.vue', '/src/components/Counter.vue'],
      ['/src/pages/index.vue', '/src/components/Panel.vue', '/src/components/Counter.vue'],
    ])
  })
})
