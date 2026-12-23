import { describe, expect, it } from 'vitest'
import { VueStaticCompileError, compilePage } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

const LU_BUTTON = `<script setup lang="ts">
const { label = 'Action' } = defineProps<{ label?: string }>()
</script>
<template>
  <button type="button" class="lu-btn"><slot>{{ label }}</slot></button>
</template>`

const LU_EMPTY = `<template>
  <div class="lu-empty"><slot>Empty</slot></div>
</template>`

const WRAPPER_SLOT = `<template>
  <ul class="wrap"><slot /></ul>
</template>`

const STATEFUL_DIALOG = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { title = 'Modal' } = defineProps<{ title?: string }>()
const internalOpen = ref(false)
</script>
<template>
  <dialog :open="internalOpen">{{ title }}</dialog>
</template>`

const STATEFUL_WATCH = `<script setup lang="ts">
import { watch } from 'vite-plugin-vue-static'
const { active = false } = defineProps<{ active?: boolean }>()
watch(() => active, () => {})
</script>
<template><div>{{ active }}</div></template>`

const STATEFUL_TPL_REF = `<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'
const el = useTemplateRef<HTMLDivElement>('box')
void el
</script>
<template><div ref="box">box</div></template>`

describe('imported Vue components inside dynamic v-if / v-for blocks (Item 16)', () => {
  it('inlines stateless components inside reactive v-if / v-else and reactive v-for (direct, nested, sole-slot)', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuButton.vue': LU_BUTTON,
      '/src/components/LuEmpty.vue': LU_EMPTY,
      '/src/components/WrapperSlot.vue': WRAPPER_SLOT,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
import LuEmpty from '../components/LuEmpty.vue'
import WrapperSlot from '../components/WrapperSlot.vue'

const hasItems = ref(false)
const items = ref(['Alpha', 'Beta'])
</script>
<template>
  <div>
    <div v-if="hasItems"><lu-button>Reset</lu-button></div>
    <LuEmpty v-else />
    <LuButton v-for="item in items" :key="item">{{ item }}</LuButton>
    <WrapperSlot>
      <li v-for="item in items"><LuButton>{{ item }}</LuButton></li>
    </WrapperSlot>
  </div>
</template>`,
    })

    const result = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    expect(result.html).toContain('<div class="lu-empty">Empty</div>')
    expect(result.html).toContain('<button type="button" class="lu-btn">Alpha</button>')
    expect(result.html).toContain('<button type="button" class="lu-btn">Beta</button>')
    expect(result.html).toMatch(
      /<li>\s*<button type="button" class="lu-btn">Alpha<\/button>\s*<\/li>/,
    )
    expect(result.scripts.filter((s) => s.fileName.startsWith('assets/js/components/'))).toEqual([])
  })

  it('compiles single-root stateful components inside reactive v-if / v-for and rejects unsupported dynamic component cases with NO_COMPONENT_IN_DYNAMIC_BLOCK', async () => {
    const outerWrap = `<script setup lang="ts">import StatefulDialog from './StatefulDialog.vue'</script><template><section><StatefulDialog /></section></template>`
    const multiRoot = `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nconst c = ref(0)</script><template><p>{{ c }}</p><span>x</span></template>`
    const slotted = `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nconst c = ref(0)</script><template><div><slot /><span>{{ c }}</span></div></template>`

    const supported = [
      `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport StatefulDialog from '../components/StatefulDialog.vue'\nconst open = ref(true)</script><template><StatefulDialog v-if="open" /></template>`,
      `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport StatefulWatch from '../components/StatefulWatch.vue'\nconst show = ref(false)</script><template><div v-if="show"><StatefulWatch :active="show" /></div></template>`,
      `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport StatefulTplRef from '../components/StatefulTplRef.vue'\nconst items = ref(['a'])</script><template><StatefulTplRef v-for="x in items" :key="x" /></template>`,
      `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport OuterWrap from '../components/OuterWrap.vue'\nconst items = ref(['a'])</script><template><div v-for="x in items"><OuterWrap /></div></template>`,
    ]
    for (const source of supported) {
      const resolver = createMemoryResolver({
        '/src/components/StatefulDialog.vue': STATEFUL_DIALOG,
        '/src/components/StatefulWatch.vue': STATEFUL_WATCH,
        '/src/components/StatefulTplRef.vue': STATEFUL_TPL_REF,
        '/src/components/OuterWrap.vue': outerWrap,
        '/src/pages/index.vue': source,
      })
      const result = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
      expect(result.scripts.some((s) => /export function mount[A-Z]/.test(s.code))).toBe(true)
    }

    const unsupported: Array<{ blockKind: 'v-if' | 'v-for'; source: string }> = [
      {
        blockKind: 'v-if',
        source: `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport MultiRoot from '../components/MultiRoot.vue'\nconst open = ref(true)</script><template><MultiRoot v-if="open" /></template>`,
      },
      {
        blockKind: 'v-if',
        source: `<script setup lang="ts">import { defineAsyncComponent, hydrateOnVisible, ref } from 'vite-plugin-vue-static'\nconst Lazy = defineAsyncComponent({ loader: () => import('../components/StatefulDialog.vue'), hydrate: hydrateOnVisible() })\nconst open = ref(true)</script><template><Lazy v-if="open" /></template>`,
      },
      {
        blockKind: 'v-for',
        source: `<script setup lang="ts">import { ref } from 'vite-plugin-vue-static'\nimport Slotted from '../components/Slotted.vue'\nconst items = ref(['a'])</script><template><Slotted v-for="x in items" :key="x"><b>{{ x }}</b></Slotted></template>`,
      },
    ]
    for (const { blockKind, source } of unsupported) {
      const resolver = createMemoryResolver({
        '/src/components/StatefulDialog.vue': STATEFUL_DIALOG,
        '/src/components/MultiRoot.vue': multiRoot,
        '/src/components/Slotted.vue': slotted,
        '/src/pages/index.vue': source,
      })
      await expect(compilePage({ entryFile: '/src/pages/index.vue', resolver })).rejects.toSatisfy(
        (err: unknown) => {
          expect(err).toBeInstanceOf(VueStaticCompileError)
          const diag = (err as VueStaticCompileError).diagnostic
          expect(diag.code).toBe('NO_COMPONENT_IN_DYNAMIC_BLOCK')
          expect(diag.message).toContain(blockKind)
          expect(/[\u4e00-\u9fa5]/.test(diag.message)).toBe(false)
          return true
        },
      )
    }
  })

  it('still allows imported components in static v-for / v-if, v-show, and non-imported custom elements', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuButton.vue': LU_BUTTON,
      '/src/components/LuEmpty.vue': LU_EMPTY,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
import LuEmpty from '../components/LuEmpty.vue'

const STATIC_LIST = ['One', 'Two']
const isEmpty = ref(false)
const showCustom = ref(true)
</script>
<template>
  <div>
    <LuButton v-for="name in STATIC_LIST">{{ name }}</LuButton>
    <LuEmpty v-show="isEmpty" />
    <my-custom-badge v-if="showCustom">ok</my-custom-badge>
  </div>
</template>`,
    })

    const result = await compilePage({ entryFile: '/src/pages/index.vue', resolver })
    expect(result.html).toContain('<button type="button" class="lu-btn">One</button>')
    expect(result.html).toContain('<button type="button" class="lu-btn">Two</button>')
    expect(result.html).toContain('class="lu-empty"')
    expect(result.html).toContain('<my-custom-badge>ok</my-custom-badge>')
  })
})

describe('layout cross-depth prop forwarding for deduplicated component JS', () => {
  it('emits identical layout.js across rootPrefix "./" and "../" when passing prop-derived data to interactive children', async () => {
    const baseResolver = createMemoryResolver({
      '/src/data/search.ts': 'export const SEARCH_ITEMS = []',
      '/src/components/LuCommand.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

interface Item {
  title: string
  href: string
}

const { items = [] } = defineProps<{ items?: Item[] }>()
const query = ref('')
const filtered = computed(() =>
  items.filter((i) => i.title.toLowerCase().includes(query.value.toLowerCase())),
)
</script>
<template>
  <div class="cmd">
    <input v-model="query" />
    <ul>
      <li v-for="item in filtered"><a :href="item.href">{{ item.title }}</a></li>
    </ul>
  </div>
</template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import LuCommand from '../components/LuCommand.vue'
import { SEARCH_ITEMS } from '../data/search'

const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
const commandItems = SEARCH_ITEMS.map((item: { title: string; path: string }) => ({
  title: item.title,
  href: \`\${rootPrefix}\${item.path}\`,
}))
</script>
<template>
  <div class="shell">
    <LuCommand :items="commandItems" />
    <main><slot /></main>
  </div>
</template>`,
      '/src/pages/index.vue': `<template><h1>Home</h1></template>`,
      '/src/pages/issues/001.vue': `<template><h1>Issue 1</h1></template>`,
    })
    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/src/data/search.ts') {
          return {
            SEARCH_ITEMS: [
              { title: 'Home', path: 'index.html' },
              { title: 'Issue 1', path: 'issues/001.html' },
            ],
          }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    const rootPage = await compilePage({
      entryFile: '/src/pages/index.vue',
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'index',
      rootPrefix: './',
      resolver,
    })
    const nestedPage = await compilePage({
      entryFile: '/src/pages/issues/001.vue',
      layouts: ['/src/pages/layout.vue'],
      pagePrefix: 'issues/001',
      rootPrefix: '../',
      resolver,
    })

    const rootLayoutJs = rootPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/layout.js',
    )
    const nestedLayoutJs = nestedPage.scripts.find(
      (s) => s.fileName === 'assets/js/components/layout.js',
    )
    expect(rootLayoutJs).toBeDefined()
    expect(nestedLayoutJs).toBeDefined()
    expect(rootLayoutJs!.code).toBe(nestedLayoutJs!.code)
    expect(rootLayoutJs!.code).toContain('rootPrefix')
    expect(rootLayoutJs!.code).not.toContain(': { title: string; path: string }')

    expect(rootPage.html).toContain('href="./issues/001.html"')
    expect(nestedPage.html).toContain('href="../issues/001.html"')
  })

  it('hoists external helper imports from stateless children inlined inside dynamic v-if with path relocation and identifier disambiguation', async () => {
    const baseResolver = createMemoryResolver({
      '/src/components/icon/icon-meta.ts': `export function resolveIconMeta(name: string) { return 'icon-' + name }`,
      '/src/components/icon/LuIcon.vue': `<script setup lang="ts">
import { resolveIconMeta } from './icon-meta'
const { name } = defineProps<{ name: string }>()
</script>
<template><i :class="resolveIconMeta(name)"></i></template>`,
      '/src/components/button/LuButton.vue': `<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
const { icon } = defineProps<{ icon?: string }>()
</script>
<template>
  <button>
    <span v-if="!icon">plain</span>
    <span v-else-if="icon"><LuIcon :name="icon" /></span>
  </button>
</template>`,
      '/src/components/button/ShadowButton.vue': `<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
const { icon } = defineProps<{ icon?: string }>()
const resolveIconMeta = 'host-local'
</script>
<template>
  <button :data-tag="resolveIconMeta">
    <span v-if="!icon">plain</span>
    <span v-else-if="icon"><LuIcon :name="icon" /></span>
  </button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref, computed } from '@vue-static-template/core'
import LuButton from '../components/button/LuButton.vue'
import ShadowButton from '../components/button/ShadowButton.vue'
const isDark = ref(false)
const themeIcon = computed(() => (isDark.value ? 'sun' : 'moon'))
function toggle() { isDark.value = !isDark.value }
</script>
<template>
  <div>
    <LuButton :icon="themeIcon" @click="toggle" />
    <ShadowButton :icon="themeIcon" />
  </div>
</template>`,
    })
    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/src/components/icon/icon-meta.ts') {
          return { resolveIconMeta: (name: string) => `icon-${name}` }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      pagePrefix: 'index',
      resolver,
    })

    const luBtn = res.scripts.find((s) => s.fileName === 'assets/js/components/lu-button.js')
    expect(luBtn).toBeDefined()
    expect(luBtn!.code).toContain("import { resolveIconMeta } from '../utils/icon-meta.js'")
    expect(luBtn!.code).toContain('resolveIconMeta((icon))')

    const shadowBtn = res.scripts.find(
      (s) => s.fileName === 'assets/js/components/shadow-button.js',
    )
    expect(shadowBtn).toBeDefined()
    expect(shadowBtn!.code).toContain(
      "import { resolveIconMeta as resolveIconMeta2 } from '../utils/icon-meta.js'",
    )
    expect(shadowBtn!.code).toContain('resolveIconMeta2((icon))')

    expect(
      res.localModules?.some(
        (m) =>
          m.fileName === 'assets/js/utils/icon-meta.js' &&
          m.sourcePath === '/src/components/icon/icon-meta.ts',
      ),
    ).toBe(true)
  })

  it('handles nested stateless inlining without intermediate shadowing and merges default/namespace imports into valid ESM', async () => {
    const baseResolver = createMemoryResolver({
      '/src/utils/fmt.ts': `export default function fmt(v: string) { return v.toUpperCase() }
export function tag(v: string) { return '[' + v + ']' }`,
      '/src/components/Inner.vue': `<script setup lang="ts">
import fmt, { tag } from '../utils/fmt'
const { text } = defineProps<{ text: string }>()
</script>
<template><b>{{ fmt(tag(text)) }}</b></template>`,
      '/src/components/Outer.vue': `<script setup lang="ts">
import Inner from './Inner.vue'
const { text } = defineProps<{ text: string }>()
const tag = 'outer-shadow'
</script>
<template><span :data-outer="tag"><Inner :text="text" /></span></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import * as fmtNs from '../utils/fmt'
import Outer from '../components/Outer.vue'
const show = ref(true)
const label = ref('hi')
function toggle() { show.value = !show.value; label.value = fmtNs.tag('ok') }
</script>
<template><button @click="toggle">go</button><div v-if="show"><Outer :text="label" /></div></template>`,
    })
    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/src/utils/fmt.ts') {
          const fn = (v: string) => v.toUpperCase()
          const tagFn = (v: string) => `[${v}]`
          return { default: fn, tag: tagFn }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }
    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      pagePrefix: 'index',
      resolver,
    })
    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!
    expect(pageJs.code).toContain("import * as fmtNs from '../utils/fmt.js'")
    expect(pageJs.code).toContain("import fmt, { tag as tag2 } from '../utils/fmt.js'")
    expect(pageJs.code).toMatch(/fmt\(tag2\(\(+label\)+\)\)/)
  })
})
