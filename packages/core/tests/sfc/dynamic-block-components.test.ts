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

describe('imported Vue components inside dynamic v-if / v-for blocks', () => {
  it('throws NO_COMPONENT_IN_DYNAMIC_BLOCK for components inside reactive v-if / v-else', async () => {
    const cases = [
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuEmpty from '../components/LuEmpty.vue'
const isEmpty = ref(true)
</script>
<template>
  <LuEmpty v-if="isEmpty" />
</template>`,
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
const show = ref(false)
</script>
<template>
  <div v-if="show">
    <section><lu-button>Reset</lu-button></section>
  </div>
</template>`,
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuEmpty from '../components/LuEmpty.vue'
const hasItems = ref(true)
</script>
<template>
  <div v-if="hasItems">Has items</div>
  <LuEmpty v-else />
</template>`,
    ]

    for (const source of cases) {
      const resolver = createMemoryResolver({
        '/src/components/LuButton.vue': LU_BUTTON,
        '/src/components/LuEmpty.vue': LU_EMPTY,
        '/src/pages/index.vue': source,
      })

      try {
        await compilePage({ entryFile: '/src/pages/index.vue', resolver })
        throw new Error('Expected VueStaticCompileError')
      } catch (err) {
        expect(err).toBeInstanceOf(VueStaticCompileError)
        const diag = (err as VueStaticCompileError).diagnostic
        expect(diag.code).toBe('NO_COMPONENT_IN_DYNAMIC_BLOCK')
        expect(diag.file).toBe('/src/pages/index.vue')
        expect(diag.line).toBeGreaterThanOrEqual(1)
        expect(diag.message).toContain('v-if')
        expect(diag.message).toContain('v-show')
        expect(/[\u4e00-\u9fa5]/.test(diag.message)).toBe(false)
      }
    }
  })

  it('throws NO_COMPONENT_IN_DYNAMIC_BLOCK for components inside reactive v-for (direct, hoisted, sole-slot, empty initial array)', async () => {
    const cases = [
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
const items = ref<string[]>([])
</script>
<template>
  <LuButton v-for="item in items">{{ item }}</LuButton>
</template>`,
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
const items = ref(['a', 'b'])
</script>
<template>
  <div class="list">
    <div v-for="item in items" class="row">
      <LuButton>{{ item }}</LuButton>
    </div>
  </div>
</template>`,
      `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '../components/LuButton.vue'
import WrapperSlot from '../components/WrapperSlot.vue'
const items = ref(['a'])
</script>
<template>
  <WrapperSlot>
    <li v-for="item in items"><LuButton>{{ item }}</LuButton></li>
  </WrapperSlot>
</template>`,
    ]

    for (const source of cases) {
      const resolver = createMemoryResolver({
        '/src/components/LuButton.vue': LU_BUTTON,
        '/src/components/WrapperSlot.vue': WRAPPER_SLOT,
        '/src/pages/index.vue': source,
      })

      try {
        await compilePage({ entryFile: '/src/pages/index.vue', resolver })
        throw new Error('Expected VueStaticCompileError')
      } catch (err) {
        expect(err).toBeInstanceOf(VueStaticCompileError)
        const diag = (err as VueStaticCompileError).diagnostic
        expect(diag.code).toBe('NO_COMPONENT_IN_DYNAMIC_BLOCK')
        expect(diag.message).toContain('v-for')
        expect(/[\u4e00-\u9fa5]/.test(diag.message)).toBe(false)
      }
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
})
