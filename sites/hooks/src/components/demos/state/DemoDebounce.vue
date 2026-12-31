<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { ref, usePage, watch } from 'vite-plugin-vue-static'
import { useDebounce } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const rawText = ref('')
const rawCount = ref(0)
const debouncedCount = ref(0)
const debounced = useDebounce(rawText, 300)

let burstTimer: number | undefined

watch(debounced, () => {
  debouncedCount.value += 1
})

function handleInput(event: Event) {
  const target = event.currentTarget
  if (!(target instanceof HTMLInputElement)) return
  rawText.value = target.value
  rawCount.value += 1
}

function handleBurst() {
  if (typeof window === 'undefined') return
  if (burstTimer !== undefined) window.clearInterval(burstTimer)
  const word = 'vue-static'
  let index = 0
  rawText.value = ''
  burstTimer = window.setInterval(() => {
    index += 1
    rawText.value = word.slice(0, index)
    rawCount.value += 1
    if (index >= word.length && burstTimer !== undefined) {
      window.clearInterval(burstTimer)
      burstTimer = undefined
    }
  }, 60)
}

function handleReset() {
  if (typeof window !== 'undefined' && burstTimer !== undefined) {
    window.clearInterval(burstTimer)
    burstTimer = undefined
  }
  rawText.value = ''
  rawCount.value = 0
  debouncedCount.value = 0
}
</script>

<template>
  <section class="hk-demo" :aria-label="isEn ? 'useDebounce live demo' : 'useDebounce 演示'">
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useDebounce(source, 300)
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn" @click="handleBurst">
          {{ isEn ? 'Simulate typing' : '模拟连续输入' }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleReset">
          {{ isEn ? 'Reset' : '重置' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <input
        type="search"
        class="hk-demo-input"
        :value="rawText"
        :aria-label="isEn ? 'Search keyword' : '搜索关键词'"
        :placeholder="
          isEn ? 'Type rapidly to compare with 300ms debounce…' : '快速输入对比 300ms 防抖…'
        "
        @input="handleInput"
      />
      <div class="hk-demo-stat-grid">
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">
            {{ isEn ? 'Instant input' : '即时输入' }} · {{ rawCount }}
            {{ isEn ? 'updates' : '次' }}
          </span>
          <span class="hk-demo-stat-value">{{ rawText || '—' }}</span>
        </div>
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">
            {{ isEn ? 'Debounced (300ms)' : '防抖输出（300ms）' }} · {{ debouncedCount }}
            {{ isEn ? 'updates' : '次' }}
          </span>
          <span class="hk-demo-stat-value is-acc">{{ debounced || '—' }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
