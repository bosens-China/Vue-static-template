import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePageBrowser } from '../../src/browser.js'
import { createMemoryResolver } from '../helpers.js'

const UI_BUTTON = `
<script setup lang="ts">
const { variant = 'default', href = '' } = defineProps<{
  variant?: 'default' | 'outline'
  href?: string
}>()
const btnClass = variant === 'outline' ? 'ui-btn ui-btn-outline' : 'ui-btn ui-btn-default'
</script>
<template>
  <a v-if="href" :href="href" :class="btnClass"><slot /></a>
  <button v-else type="button" :class="btnClass"><slot /></button>
</template>
<style scoped>
.ui-btn { cursor: pointer; }
</style>
`

const UI_CARD = `
<script setup lang="ts">
const { title = '' } = defineProps<{ title?: string }>()
</script>
<template>
  <section class="ui-card">
    <h3 v-if="title">{{ title }}</h3>
    <slot />
  </section>
</template>
<style scoped>
.ui-card { border: 1px solid #ccc; }
</style>
`

describe('component fallthrough attributes and native events', () => {
  it('forwards @click, dynamic :disabled/:class/:title, and static attrs onto static UiButton root with 0 B UiButton JS', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/UiButton.vue': UI_BUTTON,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import UiButton from '../components/UiButton.vue'
const count = ref(0)
const isZero = computed(() => count.value === 0)
const label = computed(() => (count.value > 0 ? '已点' : '未点'))
function inc() {
  count.value++
}
function dec() {
  if (count.value > 0) count.value--
}
</script>
<template>
  <main>
    <UiButton variant="outline" role="tab" class="extra-btn" :disabled="isZero" :title="label" :class="{ 'is-active': count > 0 }" @click="dec">
      - 1
    </UiButton>
    <UiButton @click="inc">+ 1 ({{ count }})</UiButton>
  </main>
</template>
<style scoped>
.extra-btn { font-weight: 700; }
</style>
`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/project/src/pages/index.vue',
        resolver,
      })

      // UiButton must emit ZERO JS files
      const scriptNames = res.scripts.map((s) => s.fileName)
      expect(scriptNames).toEqual(['assets/js/pages/index.js'])

      // Both static button class and parent fallthrough class + scoped attrs are preserved
      expect(res.html).toContain('ui-btn ui-btn-outline extra-btn')
      expect(res.html).toContain('role="tab"')
      expect(res.html).toContain('data-v-ui-button')
      expect(res.html).toContain('data-v-index')

      // Parent JS binds click listeners and preserves merged static classes on dynamic :class update
      const pageJs = res.scripts[0]!.code
      expect(pageJs).toMatch(/addEventListener\(['"]click['"], dec\)/)
      expect(pageJs).toMatch(/addEventListener\(['"]click['"], inc\)/)
      expect(pageJs).toContain('ui-btn ui-btn-outline extra-btn')
      expect(pageJs).toMatch(/toggleAttribute\(['"]disabled['"], Boolean\(getIsZero\(\)\)\)/)
      expect(pageJs).toMatch(/setAttribute\(['"]title['"]/)
    }
  })

  it('chains fallthrough classes through nested static wrappers and forwards data-c onto static root card', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/UiCard.vue': UI_CARD,
      '/project/src/components/FeatureCard.vue': `
<script setup lang="ts">
import UiCard from './UiCard.vue'
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <UiCard :title="title" class="feature-card">
    <slot />
  </UiCard>
</template>
`,
      '/project/src/components/InteractiveBox.vue': `
<script setup lang="ts">
import UiCard from './UiCard.vue'
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <UiCard class="interactive-box">
    <button type="button" @click="toggle">Toggle</button>
    <p v-show="open">Body</p>
  </UiCard>
</template>
`,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import FeatureCard from '../components/FeatureCard.vue'
import InteractiveBox from '../components/InteractiveBox.vue'
</script>
<template>
  <main>
    <FeatureCard title="Zero JS" class="hero-card">Static content</FeatureCard>
    <InteractiveBox class="outer-box" />
  </main>
</template>
`,
    })

    const res = await compilePage({
      entryFile: '/project/src/pages/index.vue',
      resolver,
    })

    // FeatureCard -> UiCard -> <section> merges all three classes with 0 JS for FeatureCard/UiCard
    expect(res.html).toContain('class="ui-card feature-card hero-card"')
    // InteractiveBox's data-c is placed directly on UiCard's <section> without extra display:contents wrapper
    expect(res.html).toContain('class="ui-card interactive-box outer-box"')
    expect(res.html).toContain('data-c="interactive-box-1"')
    expect(res.html).not.toContain('display: contents')
    expect(res.scripts.map((s) => s.fileName)).toEqual([
      'assets/js/pages/index.js',
      'assets/js/components/interactive-box.js',
    ])
  })

  it('keeps defineEmits callbacks wired on interactive child while forwarding non-prop class', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/MiniCounter.vue': `
<script setup lang="ts">
const emit = defineEmits<{ change: [value: number] }>()
const n = ref(0)
function bump() {
  n.value++
  emit('change', n.value)
}
</script>
<template>
  <div class="mini-counter">
    <button type="button" @click="bump">{{ n }}</button>
  </div>
</template>
`,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import MiniCounter from '../components/MiniCounter.vue'
const latest = ref(0)
function onUpdate(val: number) {
  latest.value = val
}
</script>
<template>
  <main>
    <MiniCounter class="mt-4" @change="onUpdate" />
    <p>{{ latest }}</p>
  </main>
</template>
`,
    })

    const res = await compilePage({
      entryFile: '/project/src/pages/index.vue',
      resolver,
    })

    expect(res.html).toContain('class="mini-counter mt-4"')
    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
    expect(pageJs).toContain('onChange: onUpdate')
    expect(pageJs).not.toContain("addEventListener('change'")
  })
})
