<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useDark } from '@/composables/useDark'
import UiButton from './ui/UiButton.vue'

const { isDark, toggle: toggleTheme } = useDark()
const ariaLabel = computed(() => (isDark.value ? '切换为浅色模式' : '切换为深色模式'))
</script>

<template>
  <UiButton
    variant="outline"
    size="icon"
    :aria-label="ariaLabel"
    :title="ariaLabel"
    class="theme-toggle text-muted-foreground"
    @click="toggleTheme"
  >
    <span v-show="isDark" class="i-lucide-sun text-base" aria-hidden="true"></span>
    <span v-show="!isDark" class="i-lucide-moon text-base" aria-hidden="true"></span>
  </UiButton>
</template>

<style scoped>
.theme-toggle:hover {
  border-color: hsl(var(--primary));
  color: hsl(var(--primary));
}
</style>
