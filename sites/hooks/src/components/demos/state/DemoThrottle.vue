<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage, watch } from 'vite-plugin-vue-static'
import { useThrottle } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const rawValue = ref(20)
const rawCount = ref(0)
const throttledCount = ref(0)
const throttled = useThrottle(rawValue, 250)

watch(throttled, () => {
  throttledCount.value += 1
})

const rawWidth = computed(() => `${rawValue.value}%`)
const throttledWidth = computed(() => `${throttled.value}%`)

function handleRange(event: Event) {
  const target = event.currentTarget
  if (!(target instanceof HTMLInputElement)) return
  rawValue.value = Number(target.value)
  rawCount.value += 1
}

function handleRapidStep() {
  rawValue.value = rawValue.value >= 100 ? 0 : Math.min(100, rawValue.value + 10)
  rawCount.value += 1
}

function handleReset() {
  rawValue.value = 20
  rawCount.value = 0
  throttledCount.value = 0
}
</script>

<template>
  <section class="hk-demo" :aria-label="isEn ? 'useThrottle live demo' : 'useThrottle 演示'">
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useThrottle(source, 250)
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn is-primary" @click="handleRapidStep">
          {{ isEn ? 'Tap +10%' : '连点 +10%' }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleReset">
          {{ isEn ? 'Reset' : '重置' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        class="hk-demo-range"
        :value="rawValue"
        :aria-label="isEn ? 'Drag slider rapidly' : '快速拖动滑块'"
        @input="handleRange"
      />
      <div class="hk-demo-stat-grid">
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">
            {{ isEn ? 'Raw value' : '实时触发' }}: {{ rawValue }}% ({{ rawCount }}
            {{ isEn ? 'events' : '次' }})
          </span>
          <div class="hk-demo-meter">
            <div class="hk-demo-meter-fill is-muted" :style="{ width: rawWidth }"></div>
          </div>
        </div>
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">
            {{ isEn ? 'Throttled (250ms)' : '节流输出（250ms）' }}: {{ throttled }}% ({{
              throttledCount
            }}
            {{ isEn ? 'events' : '次' }})
          </span>
          <div class="hk-demo-meter">
            <div class="hk-demo-meter-fill" :style="{ width: throttledWidth }"></div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
