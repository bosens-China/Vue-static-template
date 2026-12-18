<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import UiButton from './ui/UiButton.vue'

const isDark = ref(document.documentElement.classList.contains('dark'))
const ariaLabel = computed(() => (isDark.value ? '切换为浅色模式' : '切换为深色模式'))

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
  try {
    localStorage.setItem('vst-theme', isDark.value ? 'dark' : 'light')
  } catch {
    // Ignore private mode storage errors
  }
}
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
