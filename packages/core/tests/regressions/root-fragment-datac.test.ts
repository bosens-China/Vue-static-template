import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePageBrowser } from '../../src/browser.js'
import { createMemoryResolver } from '../helpers.js'

const CHILD_A = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
function inc() { count.value += 1 }
</script>
<template><button class="child-a" type="button" @click="inc">A: {{ count }}</button></template>`

const CHILD_B = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const open = ref(false)
function toggle() { open.value = !open.value }
</script>
<template><button class="child-b" type="button" @click="toggle">B: {{ open }}</button></template>`

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

function getScript(scripts: readonly { fileName: string; code: string }[], match: string): string {
  return scripts
    .filter((s) => s.fileName.includes(match))
    .map((s) => s.code)
    .join('\n')
}

describe('root fragment data-c preservation (V04-02)', () => {
  it('preserves data-c on wrapper with <template v-if>/<template v-else-if> single-child branches', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ChildA.vue': CHILD_A,
      '/src/components/ChildB.vue': CHILD_B,
      '/src/components/DemoSwitch.vue': `<script setup lang="ts">
import ChildA from './ChildA.vue'
import ChildB from './ChildB.vue'
defineProps<{ slug: string }>()
</script>
<template>
  <template v-if="slug === 'a'"><ChildA /></template>
  <template v-else-if="slug === 'b'"><ChildB /></template>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import DemoSwitch from '../components/DemoSwitch.vue'
</script>
<template>
  <main>
    <DemoSwitch slug="a" class="from-page" />
    <DemoSwitch slug="b" />
  </main>
</template>
<style scoped>
.from-page { border: 1px solid #000; }
</style>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        format: false,
      })

      // Outer wrapper anchors exist exactly once and wrap their respective inner child anchors
      expect(countOccurrences(res.html, 'data-c="demo-switch-1"')).toBe(1)
      expect(countOccurrences(res.html, 'data-c="demo-switch-2"')).toBe(1)
      expect(countOccurrences(res.html, 'data-c="demo-switch--child-a-1"')).toBe(1)
      expect(countOccurrences(res.html, 'data-c="demo-switch--child-b-1"')).toBe(1)

      expect(res.html.indexOf('data-c="demo-switch-1"')).toBeLessThan(
        res.html.indexOf('data-c="demo-switch--child-a-1"'),
      )
      expect(res.html.indexOf('data-c="demo-switch-2"')).toBeLessThan(
        res.html.indexOf('data-c="demo-switch--child-b-1"'),
      )

      // Fallthrough class and parent scoped CSS still forward through single-child <template v-if>
      expect(res.html).toContain('class="child-a from-page"')
      expect(res.html).toContain('data-v-index')

      const pageJs = getScript(res.scripts, 'pages/index.js')
      expect(pageJs).toContain(
        'initDemoSwitch(document.querySelector(\'[data-c="demo-switch-1"]\'))',
      )
      expect(pageJs).toContain(
        'initDemoSwitch2(document.querySelector(\'[data-c="demo-switch-2"]\'))',
      )
      const switchScripts = getScript(res.scripts, 'demo-switch')
      expect(switchScripts).toContain(
        'initChildA(root.querySelector(\'[data-c="demo-switch--child-a-1"]\'))',
      )
      expect(switchScripts).toContain(
        'initChildB(root.querySelector(\'[data-c="demo-switch--child-b-1"]\'))',
      )
    }
  })

  it('preserves data-c on wrapper with multi-child <template v-if>/<template v-else-if> branches', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ChildA.vue': CHILD_A,
      '/src/components/ChildB.vue': CHILD_B,
      '/src/components/MultiSwitch.vue': `<script setup lang="ts">
import ChildA from './ChildA.vue'
import ChildB from './ChildB.vue'
defineProps<{ slug: string }>()
</script>
<template>
  <template v-if="slug === 'a'"><header>Alpha</header><ChildA /></template>
  <template v-else-if="slug === 'b'"><header>Beta</header><ChildB /></template>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import MultiSwitch from '../components/MultiSwitch.vue'
</script>
<template><main><MultiSwitch slug="a" /><MultiSwitch slug="b" /></main></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })

    expect(countOccurrences(res.html, 'data-c="multi-switch-1"')).toBe(1)
    expect(countOccurrences(res.html, 'data-c="multi-switch-2"')).toBe(1)
    expect(res.html).toContain('<div data-c="multi-switch-1" style="display: contents">')
    expect(res.html).toContain('<div data-c="multi-switch-2" style="display: contents">')
    expect(res.html.indexOf('data-c="multi-switch-1"')).toBeLessThan(
      res.html.indexOf('data-c="multi-switch--child-a-1"'),
    )
    expect(res.html.indexOf('data-c="multi-switch-2"')).toBeLessThan(
      res.html.indexOf('data-c="multi-switch--child-b-1"'),
    )

    const pageJs = getScript(res.scripts, 'pages/index.js')
    expect(pageJs).toContain(
      'initMultiSwitch(document.querySelector(\'[data-c="multi-switch-1"]\'))',
    )
    expect(pageJs).toContain(
      'initMultiSwitch2(document.querySelector(\'[data-c="multi-switch-2"]\'))',
    )
  })

  it('preserves data-c on single <template> root and nested <template v-if> chains', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ChildA.vue': CHILD_A,
      '/src/components/SingleTpl.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const active = ref(false)
function flip() { active.value = !active.value }
</script>
<template><template><button class="single-btn" type="button" :class="{ active }" @click="flip">Go</button></template></template>`,
      '/src/components/NestedTpl.vue': `<script setup lang="ts">
import ChildA from './ChildA.vue'
defineProps<{ outer: boolean; inner: boolean }>()
</script>
<template>
  <template v-if="outer">
    <template v-if="inner"><ChildA /></template>
    <template v-else><span>Fallback A</span><ChildA /></template>
  </template>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import SingleTpl from '../components/SingleTpl.vue'
import NestedTpl from '../components/NestedTpl.vue'
</script>
<template><main><SingleTpl class="extra" /><NestedTpl :outer="true" :inner="true" /><NestedTpl :outer="true" :inner="false" /></main></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })

    // Single <template> wrapping one HTML element attaches data-c and fallthrough class directly
    expect(countOccurrences(res.html, 'data-c="single-tpl-1"')).toBe(1)
    expect(res.html).toMatch(/<button[^>]*class="single-btn extra"[^>]*data-c="single-tpl-1"/)
    expect(res.html).not.toContain('<div data-c="single-tpl-1"')

    // Nested <template v-if> inside <template v-if> keeps both single-child and multi-child anchors
    expect(countOccurrences(res.html, 'data-c="nested-tpl-1"')).toBe(1)
    expect(countOccurrences(res.html, 'data-c="nested-tpl-2"')).toBe(1)
    expect(res.html.indexOf('data-c="nested-tpl-1"')).toBeLessThan(
      res.html.indexOf('data-c="nested-tpl--child-a-1"'),
    )
    expect(res.html.indexOf('data-c="nested-tpl-2"')).toBeLessThan(res.html.indexOf('Fallback A'))

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain('initSingleTpl(document.querySelector(\'[data-c="single-tpl-1"]\'))')
    expect(pageJs).toContain('initNestedTpl(document.querySelector(\'[data-c="nested-tpl-1"]\'))')
    expect(pageJs).toContain('initNestedTpl(document.querySelector(\'[data-c="nested-tpl-2"]\'))')
  })

  it('preserves data-c on interactive wrapper component with root <slot />', async () => {
    const resolver = createMemoryResolver({
      '/src/components/ChildA.vue': CHILD_A,
      '/src/components/SlotWrapper.vue': `<script setup lang="ts">
import ChildA from './ChildA.vue'
console.log('slot-wrapper-init')
</script>
<template><slot><ChildA /></slot></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import ChildA from '../components/ChildA.vue'
import SlotWrapper from '../components/SlotWrapper.vue'
</script>
<template><main><SlotWrapper><span class="label">Provided</span><ChildA /></SlotWrapper><SlotWrapper /></main></template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })

    expect(countOccurrences(res.html, 'data-c="slot-wrapper-1"')).toBe(1)
    expect(countOccurrences(res.html, 'data-c="slot-wrapper-2"')).toBe(1)
    expect(res.html).toContain('<div data-c="slot-wrapper-1" style="display: contents">')
    expect(res.html).toContain('<div data-c="slot-wrapper-2" style="display: contents">')
    expect(res.html.indexOf('data-c="slot-wrapper-1"')).toBeLessThan(
      res.html.indexOf('data-c="child-a-1"'),
    )
    expect(res.html.indexOf('data-c="slot-wrapper-2"')).toBeLessThan(
      res.html.indexOf('data-c="slot-wrapper--child-a-1"'),
    )

    const pageJs = getScript(res.scripts, 'pages/index.js')
    expect(pageJs).toContain(
      'initSlotWrapper(document.querySelector(\'[data-c="slot-wrapper-1"]\'))',
    )
    expect(pageJs).toContain(
      'initSlotWrapper2(document.querySelector(\'[data-c="slot-wrapper-2"]\'))',
    )
    expect(pageJs).toContain('initChildA(document.querySelector(\'[data-c="child-a-1"]\'))')
    expect(getScript(res.scripts, 'slot-wrapper')).toContain(
      'initChildA(root.querySelector(\'[data-c="slot-wrapper--child-a-1"]\'))',
    )
  })

  it('keeps anchor when interactive root <template v-if> renders empty and omits wrapper for pure static components', async () => {
    const resolver = createMemoryResolver({
      '/src/components/EmptyInteractive.vue': `<script setup lang="ts">
defineProps<{ show: boolean }>()
console.log('empty-interactive-mounted')
</script>
<template><template v-if="show"><template v-if="false"><span>Never</span></template></template></template>`,
      '/src/components/StaticSwitch.vue': `<script setup lang="ts">
defineProps<{ mode: string }>()
</script>
<template>
  <template v-if="mode === 'a'"><div class="static-a">Static A</div></template>
  <template v-else-if="mode === 'b'"><span class="static-b1">B1</span><span class="static-b2">B2</span></template>
</template>`,
      '/src/components/StaticSlot.vue': `<template><slot /></template>`,
      '/src/pages/interactive-empty.vue': `<script setup lang="ts">
import EmptyInteractive from '../components/EmptyInteractive.vue'
</script>
<template><main><EmptyInteractive :show="false" /><EmptyInteractive :show="true" /></main></template>`,
      '/src/pages/pure-static.vue': `<script setup lang="ts">
import StaticSwitch from '../components/StaticSwitch.vue'
import StaticSlot from '../components/StaticSlot.vue'
</script>
<template><main><StaticSwitch mode="a" class="extra-static" /><StaticSwitch mode="b" /><StaticSwitch mode="none" /><StaticSlot><p>Plain slot</p></StaticSlot></main></template>
<style scoped>.extra-static { color: green; }</style>`,
    })

    const emptyRes = await compilePage({
      entryFile: '/src/pages/interactive-empty.vue',
      resolver,
      format: false,
    })
    expect(countOccurrences(emptyRes.html, 'data-c="empty-interactive-1"')).toBe(1)
    expect(countOccurrences(emptyRes.html, 'data-c="empty-interactive-2"')).toBe(1)
    const emptyPageJs = emptyRes.scripts.find(
      (s) => s.fileName === 'assets/js/pages/index.js',
    )!.code
    expect(emptyPageJs).toContain(
      'initEmptyInteractive(document.querySelector(\'[data-c="empty-interactive-1"]\'))',
    )
    expect(emptyPageJs).toContain(
      'initEmptyInteractive(document.querySelector(\'[data-c="empty-interactive-2"]\'))',
    )

    const staticRes = await compilePage({
      entryFile: '/src/pages/pure-static.vue',
      resolver,
      format: false,
    })
    expect(staticRes.scripts).toEqual([])
    expect(staticRes.html).not.toContain('data-c=')
    expect(staticRes.html).not.toContain('display: contents')
    expect(staticRes.html).toContain('class="static-a extra-static"')
    expect(staticRes.html).toContain('data-v-pure-static')
    expect(staticRes.html).toContain('<span class="static-b1">B1</span>')
    expect(staticRes.html).toContain('<p>Plain slot</p>')
  })

  it('wraps single dynamic <template v-if> and root v-for interactive components with data-c', async () => {
    const resolver = createMemoryResolver({
      '/src/components/DynTplIf.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const show = ref(true)
</script>
<template>
  <template v-if="show"><span>Dynamic</span></template>
</template>`,
      '/src/components/RootFor.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const items = ref(['x', 'y'])
</script>
<template>
  <div v-for="item in items" :key="item">{{ item }}</div>
</template>`,
      '/src/components/PrunedWrapper.vue': `<script setup lang="ts">
import ChildA from './ChildA.vue'
defineProps<{ slug: string }>()
</script>
<template>
  <template v-if="slug === 'a'"><ChildA /></template>
</template>`,
      '/src/components/ChildA.vue': CHILD_A,
      '/src/pages/index.vue': `<script setup lang="ts">
import DynTplIf from '../components/DynTplIf.vue'
import RootFor from '../components/RootFor.vue'
import PrunedWrapper from '../components/PrunedWrapper.vue'
</script>
<template>
  <main>
    <DynTplIf />
    <RootFor />
    <PrunedWrapper slug="none" />
  </main>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(countOccurrences(res.html, 'data-c="dyn-tpl-if-1"')).toBe(1)
    expect(countOccurrences(res.html, 'data-c="root-for-1"')).toBe(1)
    expect(res.html.indexOf('data-c="dyn-tpl-if-1"')).toBeLessThan(
      res.html.indexOf('data-if="dyn-tpl-if-if-1"'),
    )
    expect(res.html.indexOf('data-c="root-for-1"')).toBeLessThan(
      res.html.indexOf('data-list="root-for-list-1"'),
    )

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain('initDynTplIf(document.querySelector(\'[data-c="dyn-tpl-if-1"]\'))')
    expect(pageJs).toContain('initRootFor(document.querySelector(\'[data-c="root-for-1"]\'))')
    expect(pageJs).not.toContain('initPrunedWrapper')
  })
})
