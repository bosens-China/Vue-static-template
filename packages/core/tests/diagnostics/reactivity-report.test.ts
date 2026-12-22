import { describe, expect, it } from 'vitest'
import { inspectSfcReactivity as inspectBrowser } from '../../src/browser.js'
import { DIAGNOSTIC_CATALOG } from '../../src/diagnostics/index.js'
import { inspectSfcReactivity } from '../../src/index.js'

describe('inspectSfcReactivity and diagnostic catalog hints', () => {
  it('classifies static components with 0 B JS', () => {
    const src = `<template><h1>Hello Static</h1></template>`
    for (const inspect of [inspectSfcReactivity, inspectBrowser]) {
      const report = inspect(src, { filename: 'Static.vue' })
      expect(report.mode).toBe('static')
      expect(report.usesRuntime).toBe(false)
      expect(report.reasons[0]?.code).toBe('STATIC_ONLY')
    }
  })

  it('classifies provably safe scalar ref/computed components as erased (0 B runtime)', () => {
    const src = `<script setup lang="ts">
import { computed, ref } from '@vue-static-template/core'
const count = ref(0)
const doubled = computed(() => count.value * 2)
function inc() {
  count.value++
}
</script>
<template><button @click="inc">{{ doubled }}</button></template>`

    for (const inspect of [inspectSfcReactivity, inspectBrowser]) {
      const report = inspect(src, { filename: 'Counter.vue' })
      expect(report.mode).toBe('erased')
      expect(report.usesRuntime).toBe(false)
      expect(report.reasons[0]?.code).toBe('ERASED_SCALAR_REFS')
    }
  })

  it('reports concrete reasons when switching to @vue-static-template/core/reactivity', () => {
    const cases: Array<[string, string, string?]> = [
      [
        `<script setup lang="ts">
import { ref, watch } from '@vue-static-template/core'
const count = ref(0)
watch(count, () => {})
</script>
<template><p>{{ count }}</p></template>`,
        'REACTIVITY_API',
        'watch',
      ],
      [
        `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const state = ref({ name: 'Ada' })
</script>
<template><p>{{ state.name }}</p></template>`,
        'NON_PRIMITIVE_REF',
        'state',
      ],
      [
        `<script setup lang="ts">
import { shallowRef } from '@vue-static-template/core'
const list = shallowRef([1, 2])
</script>
<template><p>{{ list.length }}</p></template>`,
        'SHALLOW_REF',
        'list',
      ],
      [
        `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const count = ref(0)
const alias = count
</script>
<template><p>{{ alias.value }}</p></template>`,
        'REF_ESCAPE',
        'count',
      ],
      [
        `<script setup lang="ts">
import { useCounter } from './composables/counter'
const { count } = useCounter()
</script>
<template><p>{{ count }}</p></template>`,
        'EXTERNAL_COMPOSABLE',
        'useCounter',
      ],
    ]

    for (const [src, expectedCode, expectedId] of cases) {
      const report = inspectSfcReactivity(src, { filename: 'Runtime.vue' })
      expect(report.mode).toBe('runtime')
      expect(report.usesRuntime).toBe(true)
      const hit = report.reasons.find((r) => r.code === expectedCode)
      expect(hit).toBeDefined()
      if (expectedId) expect(hit?.identifier).toBe(expectedId)
      expect(hit?.line).toBeGreaterThan(0)
    }
  })

  it('provides actionable hints for newly cataloged compiler diagnostic codes', () => {
    const requiredCodes = [
      'INVALID_COMPUTED',
      'INVALID_TEMPLATE_REF',
      'INVALID_V_MODEL',
      'UNSUPPORTED_V_MODEL_MODIFIER',
      'UNSUPPORTED_COMPONENT_V_MODEL',
      'INVALID_V_FOR',
      'NO_DYNAMIC_SLOT_NAME',
      'STATIC_CHILD_DYNAMIC_PROP',
      'COMPONENT_NOT_FOUND',
      'LOCAL_MODULE_NOT_FOUND',
      'STATIC_DATA_NOT_FOUND',
      'STYLE_IMPORT_NOT_FOUND',
      'STATIC_ASSET_NOT_FOUND',
      'RESOLVER_REQUIRED',
      'NON_SERIALIZABLE_STATIC_VALUE',
    ]
    for (const code of requiredCodes) {
      const entry = DIAGNOSTIC_CATALOG[code]
      expect(entry, `missing catalog entry for ${code}`).toBeDefined()
      expect(entry!.hint.length).toBeGreaterThan(15)
    }
  })

  it('reports concrete identifier and line for UNSAFE_REF_USAGE blockers', () => {
    const unsafeWriteSrc = `<script setup lang="ts">
import { ref } from '@vue-static-template/core'
const visibleCount = ref(0)
function applyFilters() {
  try {
    visibleCount.value = 3
  } catch {
    // ignore
  }
}
</script>
<template><button @click="applyFilters">{{ visibleCount }}</button></template>`

    const writeReport = inspectSfcReactivity(unsafeWriteSrc, { filename: 'FilterBar.vue' })
    expect(writeReport.mode).toBe('runtime')
    const writeReason = writeReport.reasons.find((r) => r.code === 'UNSAFE_REF_USAGE')
    expect(writeReason).toBeDefined()
    expect(writeReason?.identifier).toBe('visibleCount')
    expect(writeReason?.line).toBe(6)

    const colComputedSrc = `<script setup lang="ts">
import { computed, ref } from '@vue-static-template/core'
const count = ref(1)
const pair = computed(() => [count.value, count.value + 1])
</script>
<template><p>{{ pair.length }}</p></template>`

    const compReport = inspectSfcReactivity(colComputedSrc, { filename: 'Pair.vue' })
    expect(compReport.mode).toBe('runtime')
    const compReason = compReport.reasons.find((r) => r.code === 'UNSAFE_REF_USAGE')
    expect(compReason).toBeDefined()
    expect(compReason?.identifier).toBe('pair')
    expect(compReason?.line).toBe(4)
  })
})
