<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const {
  label = '点赞计数',
  initial = 1,
  currentLabel = '当前值',
  doubleLabel = '双倍值',
  resetLabel = '重置',
} = defineProps<{
  label?: string
  initial?: number
  currentLabel?: string
  doubleLabel?: string
  resetLabel?: string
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
  <div class="qs-card">
    <div class="qs-info">
      <p class="qs-label">{{ label }}</p>
      <p class="qs-meta">
        {{ currentLabel }}: <strong class="qs-num">{{ count }}</strong> · {{ doubleLabel }}:
        <strong>{{ doubled }}</strong>
      </p>
    </div>

    <div class="qs-actions">
      <button type="button" class="qs-btn" :disabled="isZero" @click="decrement">- 1</button>
      <button type="button" class="qs-btn is-primary" @click="increment">+ 1</button>
      <button type="button" class="qs-btn is-ghost" @click="reset">{{ resetLabel }}</button>
    </div>
  </div>
</template>

<style scoped>
.qs-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-radius: 10px;
  border: 1px solid var(--acc-border, var(--rule2));
  background-color: var(--acc-wash, var(--surface));
}

.qs-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.qs-label {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ink);
}

.qs-meta {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ink2);
  font-variant-numeric: tabular-nums;
}

.qs-num {
  font-family: var(--mono);
  color: var(--acc);
}

.qs-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.qs-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--rule2);
  background: var(--surface-elevated, var(--bg));
  color: var(--ink);
  font: 500 0.8125rem / 1 var(--sans);
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--ink3);
    background: var(--wash-hover, var(--surface));
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &.is-primary {
    border-color: var(--acc);
    background: var(--acc);
    color: var(--acc-ink);
  }

  &.is-ghost {
    border-color: transparent;
    background: transparent;
    color: var(--ink2);
  }
}
</style>
