<script>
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
    class="counter-widget inline-flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/40 px-4 py-3"
  >
    <button
      type="button"
      class="counter-primary px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
      @click="handleAdd"
    >
      {{ label }}：{{ count }}（双倍 {{ double }}）
    </button>
    <button
      type="button"
      class="counter-reset px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm cursor-pointer"
      @click="handleReset"
    >
      重置
    </button>
  </div>
</template>

<style scoped>
.counter-widget {
  .counter-primary {
    border: none;
    transition: background-color 0.15s ease;

    &:hover {
      background-color: #059669;
    }
  }

  .counter-reset {
    transition: border-color 0.15s ease;

    &:hover {
      border-color: #94a3b8;
    }
  }
}
</style>
