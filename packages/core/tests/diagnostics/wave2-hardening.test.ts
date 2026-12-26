import { describe, expect, it } from 'vitest'
import { checkSfc, compilePage, nodeRuntime } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'
import { mountCompiledPage } from '../reliability/helpers/compile-runner.js'

describe('Wave 2 AI-first hardening checks', () => {
  it('rewrites template emit() and $emit() calls across static, v-if, and v-for in erased and signal modes', async () => {
    const childErased = `<script setup lang="ts">
const emit = defineEmits<{ close: [id: number]; ping: [] }>()
</script>
<template>
  <button class="b1" @click="emit('close', 7)">Close</button>
  <button class="b2" @click="$emit('ping')">Ping</button>
</template>`

    const childSignal = `<script setup lang="ts">
import { ref, watchEffect } from '@vue-static-template/core'
const emit = defineEmits<{ close: [id: number]; ping: [] }>()
const show = ref(true)
const items = ref([1, 2])
watchEffect(() => {})
</script>
<template>
  <div v-if="show">
    <button class="s1" v-for="n in items" :key="n" @click="emit('close', n)">{{ n }}</button>
    <button class="s2" @click="$emit('ping')">Ping</button>
  </div>
</template>`

    const pageSfc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
import ErasedChild from '../components/ErasedChild.vue'
import SignalChild from '../components/SignalChild.vue'
const log = ref('')
function onClose(id: number) {
  log.value += 'c:' + id + ','
}
function onPing() {
  log.value += 'p,'
}
</script>
<template>
  <ErasedChild @close="onClose" @ping="onPing" />
  <SignalChild @close="onClose" @ping="onPing" />
  <p class="log">{{ log }}</p>
</template>`

    const { doc } = await mountCompiledPage({
      '/src/components/ErasedChild.vue': childErased,
      '/src/components/SignalChild.vue': childSignal,
      '/src/pages/index.vue': pageSfc,
    })

    doc.querySelector('.b1')!.click()
    doc.querySelector('.b2')!.click()
    doc.querySelector('.s1')!.click()
    doc.querySelector('.s2')!.click()
    expect(doc.querySelector('.log')!.textContent).toBe('c:7,p,c:1,p,')
  })

  it('rejects CSS v-bind(), writable computed({ get, set }), dynamic emit(), and top LLM blind spots in checkSfc()', () => {
    expect(
      checkSfc(
        `<template><p>x</p></template><style scoped>.a { color: v-bind(c); }</style>`,
      ).errors.map((e) => e.code),
    ).toContain('NO_CSS_V_BIND')

    // Commented v-bind() inside CSS must be allowed
    expect(
      checkSfc(
        `<template><p>x</p></template><style scoped>/* v-bind(c) */ .a { color: red; }</style>`,
      ).ok,
    ).toBe(true)

    expect(
      checkSfc(
        `<script setup lang="ts">import { computed } from '@vue-static-template/core'\nconst x = computed({ get: () => 1, set: () => {} })</script><template>{{ x }}</template>`,
      ).errors.map((e) => e.code),
    ).toContain('INVALID_COMPUTED')

    expect(
      checkSfc(
        `<script setup lang="ts">const emit = defineEmits<{ a: [] }>()\nfunction go(n: string) { emit(n) }</script><template><button @click="go('a')">x</button></template>`,
      ).errors.map((e) => e.code),
    ).toContain('INVALID_DEFINE_EMITS')

    expect(
      checkSfc(
        `<script setup lang="ts">const props = defineProps<{ a: string }>()</script><template>{{ props.a }}</template>`,
      ).errors.map((e) => e.code),
    ).toContain('INVALID_DEFINE_PROPS')

    expect(
      checkSfc(
        `<script setup lang="ts">useSlots()</script><template><p>x</p></template>`,
      ).errors.map((e) => e.code),
    ).toContain('BANNED_VUE_API')

    expect(
      checkSfc(
        `<script setup lang="ts">import { getPages } from '@vue-static-template/markdown'</script><template><p>x</p></template>`,
      ).errors.map((e) => e.code),
    ).toContain('UNSUPPORTED_VUE_IMPORT')

    expect(
      checkSfc(`<template><p>{{ $attrs.class }}</p></template>`).errors.map((e) => e.code),
    ).toContain('STATIC_EVAL_ERROR')
    expect(
      checkSfc(`<template><p v-if="$slots.default()">x</p></template>`).errors.map((e) => e.code),
    ).toContain('STATIC_EVAL_ERROR')
    expect(
      checkSfc(`<template><div v-for="broken">x</div></template>`).errors.map((e) => e.code),
    ).toContain('INVALID_V_FOR')
    expect(
      checkSfc(`<template><input v-model.custom="x" /></template>`).errors.map((e) => e.code),
    ).toContain('UNSUPPORTED_V_MODEL_MODIFIER')
  })

  it('narrows page.rootPrefix and collapses layout + child JS to 1 shared file across directory depths', async () => {
    const files = {
      '/src/components/SiteSearch.vue': `<script setup lang="ts">
import { ref, usePage } from '@vue-static-template/core'
const page = usePage()
import SearchBox from './SearchBox.vue'
const rootPrefix = page.rootPrefix
const indexUrl = \`\${rootPrefix}assets/index.json\`
const lastUrl = ref('')
function go() {
  lastUrl.value = rootPrefix + 'docs/intro.html'
}
</script>
<template><button class="go" @click="go">{{ lastUrl }}</button><SearchBox :indexUrl="indexUrl" /></template>`,
      '/src/components/SearchBox.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const { indexUrl } = defineProps<{ indexUrl: string }>()
const url = ref('')
function load() {
  url.value = indexUrl
}
</script>
<template><button class="load" @click="load">{{ url }}</button></template>`,
      '/src/pages/layout.vue': `<script setup lang="ts">
import SiteSearch from '../components/SiteSearch.vue'
</script>
<template><header><SiteSearch /></header><main><slot /></main></template>`,
      '/src/pages/index.vue': `<template><h1>Home</h1></template>`,
      '/src/pages/docs/intro.vue': `<template><h1>Intro</h1></template>`,
    }
    const resolver = createMemoryResolver(files)
    const rootRes = await compilePage({
      entryFile: '/src/pages/index.vue',
      layouts: ['/src/pages/layout.vue'],
      rootPrefix: './',
      pageContext: {
        pathname: '/',
        route: '/',
        params: {},
        rootPrefix: './',
        base: '/',
        meta: { title: 'Home', description: 'SECRET_HOME_DESC' },
        frontmatter: {},
      },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })
    const nestedRes = await compilePage({
      entryFile: '/src/pages/docs/intro.vue',
      layouts: ['/src/pages/layout.vue'],
      rootPrefix: '../',
      pageContext: {
        pathname: '/docs/intro',
        route: '/docs/intro',
        params: {},
        rootPrefix: '../',
        base: '/',
        meta: { title: 'Intro', description: 'SECRET_INTRO_DESC' },
        frontmatter: {},
      },
      resolver,
      format: false,
      runtime: nodeRuntime,
    })

    const rootSearch = rootRes.scripts.find((s) => s.fileName.includes('site-search'))!
    const nestedSearch = nestedRes.scripts.find((s) => s.fileName.includes('site-search'))!
    const rootLayout = rootRes.scripts.find((s) => s.fileName.includes('layout'))!
    const nestedLayout = nestedRes.scripts.find((s) => s.fileName.includes('layout'))!
    expect(rootSearch.code).toBe(nestedSearch.code)
    expect(rootLayout.code).toBe(nestedLayout.code)
    expect(rootSearch.code).not.toContain('SECRET_HOME_DESC')
    expect(nestedSearch.code).not.toContain('SECRET_INTRO_DESC')
    expect(rootLayout.code).toContain('{ rootPrefix }')
    // rootPrefix-derived consts forwarded to children stay symbolic instead of forking per depth
    expect(rootSearch.code).toContain('`${rootPrefix}assets/index.json`')
    expect(rootSearch.code).not.toContain('"./assets/index.json"')
  })

  it('allows pure block-body arrow callbacks with local consts in static constants shared with computed()', async () => {
    const source = `<script setup lang="ts">
import { computed, ref } from '@vue-static-template/core'
const SEED_ISSUES = [
  { id: 1, title: 'alpha' },
  { id: 2, title: 'beta' },
]
const catalogRecords = SEED_ISSUES.map((item) => {
  const label = item.title.toUpperCase()
  return { ...item, label }
})
const q = ref('')
const filtered = computed(() => catalogRecords.filter((r) => r.label.includes(q.value)))
</script>
<template>
  <p>{{ catalogRecords.length }}</p>
  <p>{{ filtered.length }}</p>
</template>`
    const res = await compilePage({
      entryFile: '/src/pages/archive.vue',
      resolver: createMemoryResolver({ '/src/pages/archive.vue': source }),
      runtime: nodeRuntime,
      format: false,
    })
    expect(res.html).toContain('<p>2</p>')
  })

  it('points STATIC_EVAL_ERROR to the root script statement and reason (local function & top-level for loop)', async () => {
    const localFnSfc = `<script setup lang="ts">
const items = [{ title: 'hello' }]
function formatTitle(t: string) { return t.toUpperCase() }
const catalogRecords = items.map((x) => formatTitle(x.title))
</script>
<template><p>{{ catalogRecords.length }}</p></template>`

    await expect(
      compilePage({
        entryFile: '/src/pages/local-fn.vue',
        resolver: createMemoryResolver({ '/src/pages/local-fn.vue': localFnSfc }),
        runtime: nodeRuntime,
      }),
    ).rejects.toThrow(/catalogRecords.*line 4.*formatTitle.*line 3/)

    const forLoopSfc = `<script setup lang="ts">
const items = [{ group: 'a', name: 'x' }]
const map = new Map<string, string[]>()
for (const item of items) {
  map.set(item.group, [item.name])
}
const menuGroups = [...map.entries()]
</script>
<template><p>{{ menuGroups.length }}</p></template>`

    await expect(
      compilePage({
        entryFile: '/src/pages/for-loop.vue',
        resolver: createMemoryResolver({ '/src/pages/for-loop.vue': forLoopSfc }),
        runtime: nodeRuntime,
      }),
    ).rejects.toThrow(/menuGroups.*line 7.*map.*line 4.*for\.\.\.of/)
  })

  it('does not demote top-level static consts when shadowed inside callbacks, and rejects unbraced unsafe if statements in block arrows', async () => {
    const shadowedSfc = `<script setup lang="ts">
import { ref, watch } from '@vue-static-template/core'
const items = ['alpha', 'beta']
const q = ref('')
watch(q, () => {
  const items: string[] = []
  items.push(q.value)
})
</script>
<template><ul><li v-for="x in items">{{ x }}</li></ul><input v-model="q" /></template>`
    const res = await compilePage({
      entryFile: '/src/pages/shadowed.vue',
      resolver: createMemoryResolver({ '/src/pages/shadowed.vue': shadowedSfc }),
      runtime: nodeRuntime,
      format: false,
    })
    expect(res.html).toContain('<li>alpha</li>')
    expect(res.html).toContain('<li>beta</li>')

    const unsafeIfSfc = `<script setup lang="ts">
const arr = [1, 2]
const bad = arr.map((x) => {
  if (x > 0) while (false) {}
  return x
})
</script>
<template><p>{{ bad.length }}</p></template>`
    await expect(
      compilePage({
        entryFile: '/src/pages/unsafe-if.vue',
        resolver: createMemoryResolver({ '/src/pages/unsafe-if.vue': unsafeIfSfc }),
        runtime: nodeRuntime,
      }),
    ).rejects.toThrow(/STATIC_EVAL_ERROR/)
  })
})
