import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePageBrowser } from '../../src/browser.js'
import { createMemoryResolver } from '../helpers.js'

const COMP_A = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const countA = ref(1)
function incA() {
  countA.value += 1
}
</script>
<template>
  <button class="comp-a" @click="incA">A: {{ countA }}</button>
</template>
<style scoped>
.comp-a { color: #059669; }
</style>
`

const COMP_B = `
<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const countB = ref(2)
function incB() {
  countB.value += 1
}
</script>
<template>
  <button class="comp-b" @click="incB">B: {{ countB }}</button>
</template>
<style scoped>
.comp-b { color: #dc2626; }
</style>
`

describe('static v-if component dead-branch pruning', () => {
  it('emits only CompA JS and CSS when showA=true and showB=false via static props', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/CompA.vue': COMP_A,
      '/project/src/components/CompB.vue': COMP_B,
      '/project/src/pages/index.vue': `
<script setup lang="ts">
import CompA from '../components/CompA.vue'
import CompB from '../components/CompB.vue'
const { showA = true, showB = false } = defineProps<{ showA?: boolean; showB?: boolean }>()
</script>
<template>
  <main>
    <CompA v-if="showA" />
    <CompB v-if="showB" />
  </main>
</template>
`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/project/src/pages/index.vue',
        props: { showA: true, showB: false },
        resolver,
      })

      expect(res.html).toContain('comp-a')
      expect(res.html).not.toContain('comp-b')

      const styleNames = res.styles.map((s) => s.fileName)
      expect(styleNames).toContain('assets/css/components/comp-a.css')
      expect(styleNames).not.toContain('assets/css/components/comp-b.css')
      expect(res.styles.some((s) => s.code.includes('.comp-b'))).toBe(false)

      const scriptNames = res.scripts.map((s) => s.fileName)
      expect(scriptNames).toContain('assets/js/components/comp-a.js')
      expect(scriptNames).not.toContain('assets/js/components/comp-b.js')

      const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
      expect(pageJs).toContain('initCompA')
      expect(pageJs).not.toContain('CompB')
      expect(pageJs).not.toContain('comp-b')

      expect(res.usedFiles).toContain('/project/src/components/CompA.vue')
      expect(res.usedFiles).not.toContain('/project/src/components/CompB.vue')
    }
  })

  it('prunes CompB with static consts, v-else, and <template v-if>, and emits zero JS when all branches are false', async () => {
    const resolver = createMemoryResolver({
      '/project/src/components/CompA.vue': COMP_A,
      '/project/src/components/CompB.vue': COMP_B,
      '/project/src/pages/const-branch.vue': `
<script setup lang="ts">
import CompA from '../components/CompA.vue'
import CompB from '../components/CompB.vue'
const showA = true
const showB = false
</script>
<template>
  <main>
    <CompA v-if="showA" />
    <CompB v-else />
    <template v-if="showB">
      <CompB />
    </template>
  </main>
</template>
`,
      '/project/src/pages/none.vue': `
<script setup lang="ts">
import CompA from '../components/CompA.vue'
import CompB from '../components/CompB.vue'
const { showA = false, showB = false } = defineProps<{ showA?: boolean; showB?: boolean }>()
</script>
<template>
  <main>
    <CompA v-if="showA" />
    <CompB v-if="showB" />
    <p>Pure static fallback</p>
  </main>
</template>
`,
    })

    const constRes = await compilePage({
      entryFile: '/project/src/pages/const-branch.vue',
      resolver,
    })
    expect(constRes.styles.map((s) => s.fileName)).toEqual(['assets/css/components/comp-a.css'])
    expect(constRes.scripts.map((s) => s.fileName)).toEqual([
      'assets/js/pages/index.js',
      'assets/js/components/comp-a.js',
    ])
    expect(constRes.usedFiles).not.toContain('/project/src/components/CompB.vue')

    const noneRes = await compilePage({
      entryFile: '/project/src/pages/none.vue',
      resolver,
    })
    expect(noneRes.html).toContain('Pure static fallback')
    expect(noneRes.styles).toEqual([])
    expect(noneRes.scripts).toEqual([])
    expect(noneRes.usedFiles).toEqual(['/project/src/pages/none.vue'])
  })
})
