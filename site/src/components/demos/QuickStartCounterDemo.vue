<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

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
  <div class="starter-card flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
    <div class="space-y-1">
      <p class="text-sm font-semibold text-foreground m-0">{{ label }}</p>
      <p class="text-xs text-muted-foreground m-0">
        当前值：<strong class="text-primary">{{ count }}</strong
        >，双倍值：<strong>{{ doubled }}</strong>
      </p>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        class="starter-btn starter-btn-ghost px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer"
        :disabled="isZero"
        @click="decrement"
      >
        - 1
      </button>
      <button
        type="button"
        class="starter-btn starter-btn-primary px-3.5 py-1.5 rounded-lg text-sm font-semibold cursor-pointer"
        @click="increment"
      >
        + 1
      </button>
      <button
        type="button"
        class="starter-btn starter-btn-ghost px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer"
        @click="reset"
      >
        重置
      </button>
    </div>
  </div>
</template>

<style scoped>
.starter-card {
  background-color: hsl(var(--primary-soft) / 0.55);
  border-color: hsl(var(--primary) / 0.25);

  .starter-btn {
    transition:
      opacity 0.15s ease,
      border-color 0.15s ease;

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  .starter-btn-primary {
    border: none;
    background-color: hsl(var(--primary));
    color: hsl(var(--primary-foreground));

    &:hover {
      opacity: 0.9;
    }
  }

  .starter-btn-ghost {
    border: 1px solid hsl(var(--input));
    background-color: hsl(var(--background));
    color: hsl(var(--foreground));

    &:hover:not(:disabled) {
      border-color: hsl(var(--primary));
      color: hsl(var(--primary));
    }
  }
}
</style>
