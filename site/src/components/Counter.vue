<script setup lang="ts">
import { debounce } from 'lodash-es'

const { label = '点赞', start = 0 } = defineProps<{
  label?: string
  start?: number
}>()

const emit = defineEmits<{
  change: [value: number]
}>()

const count = ref(start)
const double = computed(() => count.value * 2)

const handleAdd = debounce(() => {
  count.value++
  emit('change', count.value)
}, 120)

function handleReset() {
  count.value = start
  emit('change', count.value)
}
</script>

<template>
  <div
    class="counter-widget inline-flex flex-wrap items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
  >
    <button
      type="button"
      class="counter-primary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold cursor-pointer"
      @click="handleAdd"
    >
      <span class="i-lucide-thumbs-up text-sm" aria-hidden="true"></span>
      <span>{{ label }}：{{ count }}（双倍 {{ double }}）</span>
    </button>
    <button
      type="button"
      title="重置"
      aria-label="重置计数"
      class="counter-reset inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
      @click="handleReset"
    >
      <span class="i-lucide-rotate-ccw text-sm" aria-hidden="true"></span>
    </button>
  </div>
</template>

<style scoped>
.counter-widget {
  background-color: hsl(var(--primary-soft) / 0.65);
  border-color: hsl(var(--primary) / 0.28);

  .counter-primary {
    border: none;
    transition: opacity 0.15s ease;

    &:hover {
      opacity: 0.9;
    }
  }

  .counter-reset {
    transition:
      border-color 0.15s ease,
      color 0.15s ease;

    &:hover {
      border-color: hsl(var(--primary));
      color: hsl(var(--primary));
    }
  }
}
</style>
