<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

const { label = '点赞计数', initial = 1 } = defineProps<{
  label?: string
  initial?: number
}>()

const count = ref(initial)
const doubled = computed(() => count.value * 2)
const isZero = computed(() => count.value === 0)

function increment() {
  count.value++
}

function decrement() {
  if (count.value > 0) {
    count.value--
  }
}

function reset() {
  count.value = initial
}
</script>

<template>
  <div class="starter-card">
    <div class="starter-info">
      <p class="starter-label">{{ label }}</p>
      <p class="starter-meta">
        当前值：<strong class="starter-num">{{ count }}</strong>，双倍值：<strong>{{
          doubled
        }}</strong>
      </p>
    </div>

    <LuSpace size="sm">
      <LuButton size="sm" :disabled="isZero" @click="decrement">- 1</LuButton>
      <LuButton size="sm" variant="primary" @click="increment">+ 1</LuButton>
      <LuButton size="sm" variant="ghost" @click="reset">重置</LuButton>
    </LuSpace>
  </div>
</template>

<style scoped>
.starter-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px;
  border-radius: calc(var(--ui-radius, 6px) + 4px);
  border: 1px solid var(--vst-soft-border);
  background-color: var(--vst-soft-bg);
}

.starter-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.starter-label {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.starter-meta {
  margin: 0;
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}

.starter-num {
  color: var(--ui-blue);
}
</style>
