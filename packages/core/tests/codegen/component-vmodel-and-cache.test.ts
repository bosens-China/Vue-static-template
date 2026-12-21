import { describe, expect, it } from 'vitest'
import { compilePage, createCompilePageCache } from '../../src/index.js'
import { compilePage as compilePageBrowser } from '../../src/browser.js'
import { VueStaticCompileError, type StaticDataResolver } from '../../src/types.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import { createMemoryResolver } from '../helpers.js'

const segmentedSfc = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { modelValue = 'a' } = defineProps<{ modelValue?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()
const active = ref(modelValue)
function pick(next: string) {
  active.value = next
  emit('update:modelValue', next)
}
</script>
<template>
  <button type="button" @click="pick('month')">{{ active }}</button>
</template>`

describe('V043-02: custom component v-model / v-model:arg desugaring', () => {
  it('desugars v-model in both 0B erased mode and signal mode (Node & Browser) without pruning parent ref', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuSegmented.vue': segmentedSfc,
      '/src/pages/erased.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuSegmented from '../components/LuSegmented.vue'
const period = ref('day')
</script>
<template>
  <main>
    <LuSegmented v-model="period" />
    <span class="out">{{ period }}</span>
  </main>
</template>`,
      '/src/pages/signal.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
import LuSegmented from '../components/LuSegmented.vue'
const period = ref('day')
const log: string[] = []
watch(period, (next) => {
  log.push(next)
})
</script>
<template>
  <main>
    <LuSegmented v-model="period" />
    <span class="out">{{ period }}</span>
  </main>
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const erased = await runCompile({
        entryFile: '/src/pages/erased.vue',
        resolver,
        format: false,
      })
      expect(erased.html).toContain('>day</button>')
      expect(erased.html).toContain('>day</span>')
      const erasedJs =
        erased.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(parseScriptAst(erasedJs).error).toBeNull()
      expect(erasedJs).toContain('modelValue: period')
      expect(erasedJs).toContain('onUpdateModelValue: (__v) => { period = __v; updatePeriod() }')

      const signal = await runCompile({
        entryFile: '/src/pages/signal.vue',
        resolver,
        format: false,
      })
      const signalJs =
        signal.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(parseScriptAst(signalJs).error).toBeNull()
      expect(signalJs).toContain('modelValue: unref(period)')
      expect(signalJs).toContain('onUpdateModelValue: (__v) => { period.value = __v }')
      expect(signalJs).toContain('watch(period,')
    }
  })

  it('supports named v-model:open, .trim/.number modifiers, member targets, and coexisting @update listener', async () => {
    const resolver = createMemoryResolver({
      '/src/components/DrawerBox.vue': `<script setup lang="ts">
const { open = false, title = '', count = 0 } = defineProps<{
  open?: boolean
  title?: string
  count?: number
}>()
const emit = defineEmits<{
  'update:open': [v: boolean]
  'update:title': [v: string]
  'update:count': [v: number]
}>()
function fire() {
  emit('update:open', !open)
  emit('update:title', '  ' + title + '!  ')
  emit('update:count', String(count + 41))
}
</script><template><button @click="fire">{{ open }}|{{ title }}|{{ count }}</button></template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import DrawerBox from '../components/DrawerBox.vue'
const form = ref({ open: false })
const title = ref('init')
const count = ref(1)
const extraCalls: boolean[] = []
function onOpenExtra(val: boolean) {
  extraCalls.push(val)
}
</script>
<template>
  <main>
    <DrawerBox
      v-model:open="form.open"
      v-model:title.trim="title"
      v-model:count.number="count"
      @update:open="onOpenExtra"
    />
    <p>{{ title }}:{{ count }}</p>
  </main>
</template>`,
    })

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
    expect(parseScriptAst(pageJs).error).toBeNull()
    expect(pageJs).toContain('open: unref(form).open')
    expect(pageJs).toContain('title: unref(title)')
    expect(pageJs).toContain('count: unref(count)')
    expect(pageJs).toContain('unref(form).open = __v')
    expect(pageJs).toContain('.trim()')
    expect(pageJs).toContain('Number.isNaN(__n)')
    // Coexisting v-model:open + @update:open merges into one onUpdateOpen callback (no duplicate key)
    expect(pageJs.match(/onUpdateOpen:/g)?.length).toBe(1)
    expect(pageJs).toContain('onOpenExtra')
  })

  it('throws clear compile errors instead of silently dropping invalid or unsupported component v-model', async () => {
    const baseFiles = {
      '/src/components/LuSegmented.vue': segmentedSfc,
      '/src/components/StaticBadge.vue': `<script setup lang="ts">
const { label = 'ok' } = defineProps<{ label?: string }>()
</script><template><span>{{ label }}</span></template>`,
    }

    const cases = [
      {
        code: 'UNSUPPORTED_COMPONENT_V_MODEL',
        page: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import StaticBadge from '../components/StaticBadge.vue'
const val = ref('a')
</script><template><StaticBadge v-model="val" /></template>`,
      },
      {
        code: 'INVALID_V_MODEL',
        page: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import LuSegmented from '../components/LuSegmented.vue'
const base = ref('a')
const ro = computed(() => base.value)
</script><template><LuSegmented v-model="ro" /></template>`,
      },
      {
        code: 'UNSUPPORTED_V_MODEL_MODIFIER',
        page: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuSegmented from '../components/LuSegmented.vue'
const val = ref('a')
</script><template><LuSegmented v-model.capitalize="val" /></template>`,
      },
    ]

    for (const c of cases) {
      const resolver = createMemoryResolver({ ...baseFiles, '/src/pages/index.vue': c.page })
      await expect(
        compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false }),
      ).rejects.toMatchObject({
        name: VueStaticCompileError.name,
        diagnostic: { code: c.code },
      })
    }
  })
})

describe('V043-03: cross-page CompilePageCache reuses parsed SFC & compiled scoped CSS', () => {
  it('reads and compiles shared component SFC/CSS only once across pages while keeping usedFiles complete', async () => {
    const files: Record<string, string> = {
      '/src/components/SharedCard.vue': `<script setup lang="ts">
const { title = 'Card' } = defineProps<{ title?: string }>()
</script>
<template><article class="shared-card"><h2>{{ title }}</h2></article></template>
<style scoped>
.shared-card { border: 1px solid #ddd; }
.shared-card h2 { font-size: 16px; }
</style>`,
      '/src/pages/a.vue': `<script setup lang="ts">
import SharedCard from '../components/SharedCard.vue'
</script><template><SharedCard title="Page A" /></template>`,
      '/src/pages/b.vue': `<script setup lang="ts">
import SharedCard from '../components/SharedCard.vue'
</script><template><SharedCard title="Page B" /></template>`,
      '/src/pages/c.vue': `<script setup lang="ts">
import SharedCard from '../components/SharedCard.vue'
</script><template><SharedCard title="Page C" /></template>`,
    }

    const baseResolver = createMemoryResolver(files)
    const readCounts = new Map<string, number>()
    const countingResolver: StaticDataResolver = {
      resolveImport: (s, i) => baseResolver.resolveImport(s, i),
      loadStaticData: (f) => baseResolver.loadStaticData(f),
      readFile: (f) => {
        readCounts.set(f, (readCounts.get(f) ?? 0) + 1)
        return baseResolver.readFile(f)
      },
    }

    const compileCache = createCompilePageCache()
    for (const entry of ['/src/pages/a.vue', '/src/pages/b.vue', '/src/pages/c.vue']) {
      const res = await compilePage({
        entryFile: entry,
        resolver: countingResolver,
        compileCache,
        format: false,
      })
      expect(res.usedFiles).toContain('/src/components/SharedCard.vue')
      expect(res.html).toContain('data-v-shared-card')
      expect(res.styles.some((s) => s.code.includes('.shared-card[data-v-shared-card]'))).toBe(true)
    }

    expect(readCounts.get('/src/components/SharedCard.vue')).toBe(1)

    // After clearing cache, shared component is re-read cleanly
    compileCache.clear()
    await compilePage({
      entryFile: '/src/pages/a.vue',
      resolver: countingResolver,
      compileCache,
      format: false,
    })
    expect(readCounts.get('/src/components/SharedCard.vue')).toBe(2)
  })
})
