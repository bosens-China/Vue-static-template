import { describe, expect, it } from 'vitest'
import { mountCompiledPage } from '../../reliability/helpers/compile-runner.js'

const PAGINATION_SFC = `<script setup lang="ts">
const page = defineModel<number>('page', { default: 1 })
const pageSize = defineModel<number>('page-size', { default: 10 })

function nextPage() {
  page.value += 1
}

function setTwenty() {
  pageSize.value = 20
}
</script>
<template>
  <div class="pager">
    <span class="child-info">{{ page }}/{{ pageSize }}</span>
    <button class="child-next" type="button" @click="nextPage">next</button>
    <button class="child-size" type="button" @click="setTwenty">size20</button>
  </div>
</template>`

describe('multiple named defineModel bindings on a single component', () => {
  for (const signalParent of [false, true]) {
    it(`syncs v-model:page and v-model:page-size bidirectionally (${signalParent ? 'signal' : 'erased'} parent)`, async () => {
      const parentScript = signalParent
        ? `import { ref, watch } from 'vite-plugin-vue-static'
import Pagination from '../components/Pagination.vue'
const page = ref(2)
const pageSize = ref(15)
const log = ref<string[]>([])
watch([page, pageSize], ([p, s]) => { log.value.push(\`\${p}:\${s}\`) }, { flush: 'sync' })
function jump() { page.value = 5 }
function compact() { pageSize.value = 50 }`
        : `import { ref } from 'vite-plugin-vue-static'
import Pagination from '../components/Pagination.vue'
const page = ref(2)
const pageSize = ref(15)
function jump() { page.value = 5 }
function compact() { pageSize.value = 50 }`

      const app = await mountCompiledPage({
        '/src/components/Pagination.vue': PAGINATION_SFC,
        '/src/pages/index.vue': `<script setup lang="ts">
${parentScript}
</script>
<template>
  <main>
    <Pagination v-model:page="page" v-model:page-size="pageSize" />
    <span class="parent-info">{{ page }}:{{ pageSize }}</span>
    <button class="parent-jump" type="button" @click="jump">jump</button>
    <button class="parent-compact" type="button" @click="compact">compact</button>
  </main>
</template>`,
      })

      expect(app.html).toContain('>2</span>/<span')
      expect(app.html).toContain('>15</span>')
      expect(app.doc.querySelector('.child-info')!.textContent).toBe('2/15')
      expect(app.doc.querySelector('.parent-info')!.textContent).toBe('2:15')

      // Child mutates page and page-size -> parent updates both
      app.doc.querySelector('.child-next')!.click()
      expect(app.doc.querySelector('.child-info')!.textContent).toBe('3/15')
      expect(app.doc.querySelector('.parent-info')!.textContent).toBe('3:15')

      app.doc.querySelector('.child-size')!.click()
      expect(app.doc.querySelector('.child-info')!.textContent).toBe('3/20')
      expect(app.doc.querySelector('.parent-info')!.textContent).toBe('3:20')

      // Parent mutates page and page-size -> child updates both
      app.doc.querySelector('.parent-jump')!.click()
      expect(app.doc.querySelector('.child-info')!.textContent).toBe('5/20')
      expect(app.doc.querySelector('.parent-info')!.textContent).toBe('5:20')

      app.doc.querySelector('.parent-compact')!.click()
      expect(app.doc.querySelector('.child-info')!.textContent).toBe('5/50')
      expect(app.doc.querySelector('.parent-info')!.textContent).toBe('5:50')
    })
  }
})
