<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const { label = '', checked = false } = defineProps<{
  label?: string
  checked?: boolean
}>()

const emit = defineEmits<{
  change: [checked: boolean]
}>()

const enabled = ref(checked)
const ariaChecked = computed(() => (enabled.value ? 'true' : 'false'))
const statusText = computed(() => (enabled.value ? '已开启' : '已关闭'))

function toggleSwitch() {
  enabled.value = !enabled.value
  emit('change', enabled.value)
}
</script>

<template>
  <div class="inline-flex items-center gap-3">
    <button
      type="button"
      role="switch"
      :aria-checked="ariaChecked"
      class="ui-switch-track inline-flex items-center w-11 h-6 rounded-full p-0.5 cursor-pointer"
      :class="{ 'ui-switch-on': enabled }"
      @click="toggleSwitch"
    >
      <span class="ui-switch-thumb block w-5 h-5 rounded-full bg-background shadow-sm"></span>
    </button>
    <span v-if="label" class="text-sm font-medium text-foreground">{{ label }}</span>
    <span class="text-xs text-muted-foreground">{{ statusText }}</span>
  </div>
</template>

<style scoped>
.ui-switch-track {
  background-color: hsl(var(--input));
  transition: background-color 0.18s ease;

  &.ui-switch-on {
    background-color: hsl(var(--primary));

    .ui-switch-thumb {
      transform: translateX(20px);
    }
  }
}

.ui-switch-thumb {
  transition: transform 0.18s ease;
}
</style>
