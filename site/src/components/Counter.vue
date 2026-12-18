<script setup lang="ts">
import { debounce } from 'lodash-es'
import { computed, ref } from 'vite-plugin-vue-static'
import UiButton from './ui/UiButton.vue'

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
    <UiButton class="counter-primary font-semibold" @click="handleAdd">
      <span class="i-lucide-thumbs-up text-sm" aria-hidden="true"></span>
      <span>{{ label }}：{{ count }}（双倍 {{ double }}）</span>
    </UiButton>
    <UiButton
      variant="outline"
      size="icon"
      title="重置"
      aria-label="重置计数"
      class="counter-reset text-muted-foreground"
      @click="handleReset"
    >
      <span class="i-lucide-rotate-ccw text-sm" aria-hidden="true"></span>
    </UiButton>
  </div>
</template>

<style scoped>
.counter-widget {
  background-color: hsl(var(--primary-soft) / 0.65);
  border-color: hsl(var(--primary) / 0.28);

  .counter-reset:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }
}
</style>
