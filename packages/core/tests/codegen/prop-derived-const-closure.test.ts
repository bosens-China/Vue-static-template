import { describe, expect, it } from 'vitest'
import { compilePage } from '../../src/index.js'
import { compilePage as compilePageBrowser } from '../../src/browser.js'
import { parseScriptAst } from '../../src/utils/ast.js'
import type { StaticDataResolver } from '../../src/types.js'
import { createMemoryResolver } from '../helpers.js'

describe('V061-01: transitive prop-derived const closure and dynamic block refs', () => {
  it('retains chained prop-derived consts (Node & Browser) and executes without ReferenceError', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuPagination.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const { total = 120, pageSize = 10, currentPage = 1 } = defineProps<{
  total?: number
  pageSize?: number
  currentPage?: number
}>()
const safeTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0
const safePageSize = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10
const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize))
const unusedA = safeTotal + 1
const unusedB = unusedA * 2
const page = ref(Math.min(currentPage, totalPages))
function next() {
  if (page.value < totalPages) page.value++
}
</script>
<template>
  <button type="button" @click="next">{{ page }} / {{ totalPages }}</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import LuPagination from '../components/LuPagination.vue'
</script>
<template>
  <LuPagination :total="200" :page-size="25" :current-page="2" />
</template>`,
    })

    for (const runCompile of [compilePage, compilePageBrowser]) {
      const res = await runCompile({
        entryFile: '/src/pages/index.vue',
        resolver,
        format: false,
      })
      const js =
        res.scripts.find((s) => s.fileName === 'assets/js/components/lu-pagination.js')?.code ?? ''
      expect(parseScriptAst(js).error).toBeNull()
      const idxSafeTotal = js.indexOf('const safeTotal =')
      const idxSafePageSize = js.indexOf('const safePageSize =')
      const idxTotalPages = js.indexOf('const totalPages =')
      expect(idxSafeTotal).toBeGreaterThan(-1)
      expect(idxSafePageSize).toBeGreaterThan(-1)
      expect(idxTotalPages).toBeGreaterThan(idxSafeTotal)
      expect(idxTotalPages).toBeGreaterThan(idxSafePageSize)
      expect(js).not.toContain('unusedA')
      expect(js).not.toContain('unusedB')

      // Execute generated init function against minimal mock DOM to ensure no ReferenceError
      const execBody = js.replace(
        /^export\s+function\s+initLuPagination/,
        'function initLuPagination',
      )
      const initFn = new Function(`${execBody}; return initLuPagination;`)() as (
        root: unknown,
        props?: Record<string, unknown>,
      ) => void
      const textNode = { textContent: '' }
      let clickHandler: (() => void) | null = null
      const root = {
        querySelector: () => textNode,
        addEventListener: (_evt: string, fn: () => void) => {
          clickHandler = fn
        },
      }
      initFn(root, { total: 45, pageSize: 20, currentPage: 2 })
      expect(textNode.textContent).toBe('2')
      clickHandler?.()
      expect(textNode.textContent).toBe('3')
      clickHandler?.()
      expect(textNode.textContent).toBe('3')
    }
  })

  it('retains chained prop-derived consts in signal mode with reactive v-model prop', async () => {
    const resolver = createMemoryResolver({
      '/src/components/LuTab.vue': `<script setup lang="ts">
import { ref, watch } from 'vite-plugin-vue-static'
const { modelValue = 'a', keys = ['a', 'b', 'c'] } = defineProps<{
  modelValue?: string
  keys?: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()
const initialKey = modelValue
const preferredIndex = Math.max(0, keys.indexOf(initialKey))
const activeIdx = ref(preferredIndex)
watch(
  () => modelValue,
  (next) => {
    const idx = keys.indexOf(next)
    if (idx >= 0) activeIdx.value = idx
  },
)
function pick(i: number) {
  activeIdx.value = i
  emit('update:modelValue', keys[i] ?? 'a')
}
</script>
<template>
  <button type="button" @click="pick(1)">{{ activeIdx }}</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuTab from '../components/LuTab.vue'
const tab = ref('b')
</script>
<template>
  <LuTab v-model="tab" />
</template>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const js = res.scripts.find((s) => s.fileName === 'assets/js/components/lu-tab.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    const idxSignal = js.indexOf('const __prop_modelValue = ref(')
    const idxInitialKey = js.indexOf('const initialKey = __prop_modelValue.value')
    const idxPreferred = js.indexOf('const preferredIndex =')
    expect(idxSignal).toBeGreaterThan(-1)
    expect(idxInitialKey).toBeGreaterThan(idxSignal)
    expect(idxPreferred).toBeGreaterThan(idxInitialKey)
  })

  it('expands prop-derived const dependencies on static consts, useId, and local util imports', async () => {
    const files: Record<string, string> = {
      '/src/utils/math.ts': `export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}`,
      '/src/components/Stepper.vue': `<script setup lang="ts">
import { ref, useId } from 'vite-plugin-vue-static'
import { clamp } from '../utils/math'
const MIN_STEP = 1
const MAX_STEP = 50
const uid = useId()
const { step = 5 } = defineProps<{ step?: number }>()
const safeStep = clamp(step, MIN_STEP, MAX_STEP)
const labelPrefix = \`\${uid}-step-\${safeStep}\`
const count = ref(safeStep)
function inc() {
  count.value += safeStep
}
</script>
<template>
  <button type="button" :data-label="\`\${labelPrefix}-\${count}\`" @click="inc">{{ count }}</button>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import Stepper from '../components/Stepper.vue'
</script>
<template>
  <Stepper :step="10" />
</template>`,
    }
    const base = createMemoryResolver(files)
    const resolver: StaticDataResolver = {
      ...base,
      async loadStaticData(filePath) {
        if (filePath === '/src/utils/math.ts') {
          return {
            clamp: (n: number, min: number, max: number) => Math.min(max, Math.max(min, n)),
          }
        }
        return base.loadStaticData(filePath)
      },
    }

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const js = res.scripts.find((s) => s.fileName === 'assets/js/components/stepper.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    expect(js).toContain("import { clamp } from '../utils/math.js'")
    const idxMin = js.indexOf('const MIN_STEP = 1')
    const idxMax = js.indexOf('const MAX_STEP = 50')
    const idxUid = js.indexOf('const uid = ')
    const idxSafeStep = js.indexOf('const safeStep = clamp(step, MIN_STEP, MAX_STEP)')
    const idxLabelPrefix = js.indexOf('const labelPrefix =')
    expect(idxMin).toBeGreaterThan(-1)
    expect(idxMax).toBeGreaterThan(-1)
    expect(idxUid).toBeGreaterThan(-1)
    expect(idxSafeStep).toBeGreaterThan(idxMin)
    expect(idxSafeStep).toBeGreaterThan(idxMax)
    expect(idxLabelPrefix).toBeGreaterThan(idxSafeStep)
    expect(idxLabelPrefix).toBeGreaterThan(idxUid)
  })

  it('retains prop-derived consts in dynamic v-if/v-for without leaking inlined static values or shadowed v-for locals', async () => {
    const resolver = createMemoryResolver({
      '/src/components/DynamicPanel.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const UNIT = 'pg'
const { total = 100, pageSize = 20 } = defineProps<{
  total?: number
  pageSize?: number
}>()
const safeTotal = Math.max(0, total)
const safePageSize = Math.max(1, pageSize)
const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize))
const unusedA = safeTotal + 99
const show = ref(false)
const items = ref(['a', 'b'])
function toggle() {
  show.value = !show.value
}
</script>
<template>
  <div>
    <button type="button" @click="toggle">toggle</button>
    <p v-if="show">{{ totalPages }} {{ UNIT }}</p>
    <ul>
      <li v-for="unusedA in items">{{ unusedA }}-{{ totalPages }}</li>
    </ul>
  </div>
</template>`,
      '/src/pages/index.vue': `<script setup lang="ts">
import DynamicPanel from '../components/DynamicPanel.vue'
</script>
<template>
  <DynamicPanel :total="60" :page-size="15" />
</template>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const js =
      res.scripts.find((s) => s.fileName === 'assets/js/components/dynamic-panel.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    expect(js).not.toContain('const UNIT =')
    expect(js).not.toContain('const unusedA =')
    expect(js).toContain('"pg"')
    expect(js).toContain('const safeTotal =')
    expect(js).toContain('const safePageSize =')
    expect(js).toContain('const totalPages =')
  })

  it('does not leak non-JSON static objects or large static arrays inlined inside dynamic v-if', async () => {
    const files: Record<string, string> = {
      '/src/data/site.ts': `export const meta = { title: 'Docs', buildTime: new Date(0) }
export const CATALOG = ['a', 'b', 'c']`,
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { meta, CATALOG } from '../data/site'
const open = ref(false)
function toggle() {
  open.value = !open.value
}
</script>
<template>
  <button type="button" @click="toggle">toggle</button>
  <p v-if="open">{{ meta.title }} ({{ CATALOG.length }})</p>
</template>`,
    }
    const base = createMemoryResolver(files)
    const resolver: StaticDataResolver = {
      ...base,
      async loadStaticData(filePath) {
        if (filePath === '/src/data/site.ts') {
          return {
            meta: { title: 'Docs', buildTime: new Date(0) },
            CATALOG: ['a', 'b', 'c'],
          }
        }
        return base.loadStaticData(filePath)
      },
    }

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    expect(js).toContain('"Docs"')
    expect(js).toContain('3')
    expect(js).not.toContain('const meta =')
    expect(js).not.toContain('const CATALOG =')
    expect(js).not.toContain("from '../utils/site.js'")
  })

  it('keeps root page static const folding without emitting unused upstream intermediates', async () => {
    const resolver = createMemoryResolver({
      '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const base = 10
const doubled = base * 2
const total = doubled + 5
const count = ref(0)
function bump() {
  count.value += total
}
</script>
<template>
  <button type="button" @click="bump">{{ count }}</button>
</template>`,
    })

    const res = await compilePage({
      entryFile: '/src/pages/index.vue',
      resolver,
      format: false,
    })
    const js = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')?.code ?? ''
    expect(parseScriptAst(js).error).toBeNull()
    expect(js).toContain('const total = 25')
    expect(js).not.toContain('const base =')
    expect(js).not.toContain('const doubled =')
  })
})
