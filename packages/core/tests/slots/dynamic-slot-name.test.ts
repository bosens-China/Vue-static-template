import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage, compileSfc } from '../../src/index.js'
import {
  VueStaticCompileError as BrowserCompileError,
  compilePageBrowser,
  compileSfcBrowser,
} from '../../src/browser.js'
import { createMemoryResolver } from '../helpers.js'

const TABS_SFC = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

interface TabItem {
  key: string
  label: string
}

const { tabs, defaultTab } = defineProps<{
  tabs: TabItem[]
  defaultTab?: string
}>()

const active = ref(defaultTab ?? tabs[0]?.key ?? '')

function selectTab(key: string): void {
  active.value = key
}
</script>

<template>
  <div class="tabs">
    <div class="tab-list" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        role="tab"
        :aria-selected="active === tab.key"
        @click="selectTab(tab.key)"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      v-for="(tab, idx) in tabs"
      :key="tab.key"
      class="tab-panel"
      role="tabpanel"
      v-show="active === tab.key"
    >
      <slot :name="tab.key" :tab="tab" :index="idx">
        <p class="fallback">Fallback for {{ tab.label }}</p>
      </slot>
    </div>
  </div>
</template>
`

const TABS_PAGE_SFC = `
<script setup lang="ts">
import Tabs from '../components/Tabs.vue'

const tabs = [
  { key: 'overview', label: 'Overview' },
  { key: 'api', label: 'API' },
  { key: 'faq', label: 'FAQ' },
]
</script>

<template>
  <main>
    <Tabs :tabs="tabs" default-tab="overview">
      <template #overview="{ tab, index, name }">
        <section>Overview panel ({{ tab.key }} #{{ index }} leaked={{ name === undefined ? 'none' : name }})</section>
      </template>
      <template #api="{ tab }">
        <section>API panel for {{ tab.label }}</section>
      </template>
    </Tabs>
  </main>
</template>
`

async function expectCompileErrorCode(
  fn: () => Promise<unknown>,
  expectedCode: string,
  ErrorCtor: typeof VueStaticCompileError = VueStaticCompileError,
): Promise<void> {
  let caught: unknown
  try {
    await fn()
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(ErrorCtor)
  expect((caught as VueStaticCompileError).diagnostic.code).toBe(expectedCode)
}

describe('static <slot :name="expr" /> support', () => {
  it('renders a multi-panel Tabs component with static v-for, scoped props, fallback, and no leaked name', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Tabs.vue': TABS_SFC,
      '/src/pages/index.vue': TABS_PAGE_SFC,
    })

    const [nodeRes, browserRes] = await Promise.all([
      compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false }),
      compilePageBrowser({ entryFile: '/src/pages/index.vue', resolver, format: false }),
    ])

    expect(nodeRes.html).toBe(browserRes.html)
    expect(nodeRes.html).toContain('Overview panel (overview #0 leaked=none)')
    expect(nodeRes.html).toContain('API panel for API')
    expect(nodeRes.html).toContain('<p class="fallback">Fallback for FAQ</p>')
    expect(nodeRes.scripts.some((s) => s.fileName === 'assets/js/components/tabs.js')).toBe(true)
    expect(browserRes.scripts.some((s) => s.fileName === 'assets/js/components/tabs.js')).toBe(true)
  })

  it('supports static expressions, consts, props, numeric names, shorthand :name, and explicit default', async () => {
    const resolver = createMemoryResolver({
      '/src/components/PanelGrid.vue': `
<script setup lang="ts">
const { count = 2, name = 'header', explicitDefault = 'default' } = defineProps<{
  count?: number
  name?: string
  explicitDefault?: string
}>()
const prefix = 'panel-'
const indices = [0, 1]
</script>
<template>
  <section>
    <header><slot :name>No header</slot></header>
    <div v-for="i in count" :key="i"><slot :name="prefix + i">Missing {{ i }}</slot></div>
    <ol><li v-for="n in indices" :key="n"><slot :name="n">Num {{ n }}</slot></li></ol>
    <footer><slot :name="explicitDefault">No default</slot></footer>
  </section>
</template>
`,
      '/src/pages/index.vue': `
<script setup lang="ts">
import PanelGrid from '../components/PanelGrid.vue'
</script>
<template>
  <PanelGrid>
    <template #header>Top Title</template>
    <template #panel-1>First Panel</template>
    <template #0>Zero Slot</template>
    <span>Default Body</span>
  </PanelGrid>
</template>
`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('<header>Top Title</header>')
    expect(res.html).toContain('<div>First Panel</div>')
    expect(res.html).toContain('<div>Missing 2</div>')
    expect(res.html).toContain('<li>Zero Slot</li>')
    expect(res.html).toContain('<li>Num 1</li>')
    expect(res.html).toContain('<footer><span>Default Body</span></footer>')
    expect(res.scripts).toEqual([])
  })

  it('matches Vue 3 semantics for null/undefined/empty :name, bare name, attribute order, and v-bind="obj"', async () => {
    const resolver = createMemoryResolver({
      '/src/components/Semantics.vue': `
<script setup lang="ts">
const nullName: string | null = null
const undefName: string | undefined = undefined
const emptyName = ''
const bindObj = { name: 'from-vbind', role: 'admin' }
</script>
<template>
  <article>
    <p class="null-case"><slot :name="nullName">null-fallback</slot></p>
    <p class="undef-case"><slot :name="undefName">undef-fallback</slot></p>
    <p class="empty-case"><slot :name="emptyName">empty-fallback</slot></p>
    <p class="static-empty"><slot name="">static-empty-fallback</slot></p>
    <p class="bare-name"><slot name /></p>
    <p class="override-order"><slot name="first" :name="'second'">order-fallback</slot></p>
    <p class="vbind-only"><slot v-bind="bindObj">vbind-fallback</slot></p>
    <p class="vbind-and-name"><slot :name="'named'" v-bind="bindObj">named-fallback</slot></p>
  </article>
</template>
`,
      '/src/pages/index.vue': `
<script setup lang="ts">
import Semantics from '../components/Semantics.vue'
</script>
<template>
  <Semantics>
    <template #default="slotData">default(name={{ slotData.name ?? 'none' }},role={{ slotData.role ?? 'none' }})</template>
    <template #second>matched-second</template>
    <template #from-vbind>should-not-match</template>
    <template #named="{ name, role }">named(name={{ name }},role={{ role }})</template>
  </Semantics>
</template>
`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('<p class="null-case">null-fallback</p>')
    expect(res.html).toContain('<p class="undef-case">undef-fallback</p>')
    expect(res.html).toContain('<p class="empty-case">empty-fallback</p>')
    expect(res.html).toContain('<p class="static-empty">static-empty-fallback</p>')
    expect(res.html).toContain('<p class="bare-name">default(name=none,role=none)</p>')
    expect(res.html).toContain('<p class="override-order">matched-second</p>')
    expect(res.html).toContain('<p class="vbind-only">default(name=from-vbind,role=admin)</p>')
    expect(res.html).toContain('<p class="vbind-and-name">named(name=from-vbind,role=admin)</p>')
    expect(res.html).not.toContain('should-not-match')
  })

  it('hoists sole-slot dynamic v-for onto tbody with static :name and ignores pruned v-if="false"', async () => {
    const resolver = createMemoryResolver({
      '/src/components/DynamicTable.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { bodySlot = 'body', showDead = false } = defineProps<{
  bodySlot?: string
  showDead?: boolean
}>()
const reactiveDeadSlot = ref('body')
</script>
<template>
  <table>
    <tbody><slot :name="bodySlot" /></tbody>
    <tfoot><slot v-if="showDead" :name="reactiveDeadSlot" /></tfoot>
  </table>
</template>
`,
      '/src/pages/index.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import DynamicTable from '../components/DynamicTable.vue'
const rows = ref(['Alice', 'Bob'])
function addRow(): void {
  rows.value = [...rows.value, 'Carol']
}
</script>
<template>
  <main>
    <DynamicTable body-slot="rows">
      <template #rows>
        <tr v-for="r in rows" :key="r"><td>{{ r }}</td></tr>
      </template>
    </DynamicTable>
    <button type="button" @click="addRow">Add</button>
  </main>
</template>
`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toMatch(
      /<tbody data-list="[^"]+"><tr><td>Alice<\/td><\/tr><tr><td>Bob<\/td><\/tr><\/tbody>/,
    )
    expect(res.html).not.toContain('<div data-list=')
    expect(res.html).toContain('<tfoot></tfoot>')
  })

  it('throws NO_DYNAMIC_SLOT_NAME for reactive :name in Node and Browser, while allowing shadowed v-for vars', async () => {
    const reactiveRefSfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const activeTab = ref('overview')
</script>
<template><slot :name="activeTab" /></template>
`
    const reactiveComputedSfc = `
<script setup lang="ts">
import { ref, computed } from 'vite-plugin-vue-static'
const idx = ref(1)
const currentSlot = computed(() => 'panel-' + idx.value)
</script>
<template><slot :name="currentSlot" /></template>
`
    const reactiveInForSfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const tabs = [{ key: 'a' }]
const suffix = ref('1')
</script>
<template><div v-for="tab in tabs" :key="tab.key"><slot :name="tab.key + '-' + suffix" /></div></template>
`
    const reactiveShorthandSfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const name = ref('a')
</script>
<template><slot :name /></template>
`
    const reactiveSoleSlotSfc = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const bodySlot = ref('rows')
</script>
<template><table><tbody><slot :name="bodySlot" /></tbody></table></template>
`

    await expectCompileErrorCode(
      () => compileSfc(reactiveRefSfc, 'BadRef.vue'),
      'NO_DYNAMIC_SLOT_NAME',
    )
    await expectCompileErrorCode(
      () => compileSfcBrowser(reactiveRefSfc, 'BadRef.vue'),
      'NO_DYNAMIC_SLOT_NAME',
      BrowserCompileError,
    )
    await expectCompileErrorCode(
      () => compileSfc(reactiveComputedSfc, 'BadComputed.vue'),
      'NO_DYNAMIC_SLOT_NAME',
    )
    await expectCompileErrorCode(
      () => compileSfc(reactiveInForSfc, 'BadFor.vue'),
      'NO_DYNAMIC_SLOT_NAME',
    )
    await expectCompileErrorCode(
      () => compileSfc(reactiveShorthandSfc, 'BadShorthand.vue'),
      'NO_DYNAMIC_SLOT_NAME',
    )
    await expectCompileErrorCode(
      () => compileSfc(reactiveSoleSlotSfc, 'BadSoleSlot.vue'),
      'NO_DYNAMIC_SLOT_NAME',
    )

    // Shadowed loop variable `tab` overrides outer reactive ref `tab`
    const resolver = createMemoryResolver({
      '/src/components/Shadowed.vue': `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const tab = ref('reactive-outer')
const tabs = [{ key: 'alpha' }, { key: 'beta' }]
function touch(): string { return tab.value }
</script>
<template>
  <div>
    <button type="button" @click="touch">{{ tab }}</button>
    <section v-for="tab in tabs" :key="tab.key"><slot :name="tab.key">empty</slot></section>
  </div>
</template>
`,
      '/src/pages/index.vue': `
<script setup lang="ts">
import Shadowed from '../components/Shadowed.vue'
</script>
<template>
  <Shadowed>
    <template #alpha>Alpha Content</template>
  </Shadowed>
</template>
`,
    })
    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('<section>Alpha Content</section>')
    expect(res.html).toContain('<section>empty</section>')
  })
})
