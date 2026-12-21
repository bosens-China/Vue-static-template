<script setup lang="ts">
import { debounce } from 'lodash-es'
import { computed, ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'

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
  <div class="counter-widget">
    <LuButton variant="primary" icon="zap" @click="handleAdd">
      {{ label }}：{{ count }}（双倍 {{ double }}）
    </LuButton>
    <LuButton
      variant="default"
      icon="refresh-cw"
      iconOnly
      ariaLabel="重置计数"
      @click="handleReset"
    />
  </div>
</template>

<style scoped>
.counter-widget {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: calc(var(--ui-radius, 6px) + 4px);
  border: 1px solid var(--vst-soft-border);
  background-color: var(--vst-soft-bg);
}
</style>
