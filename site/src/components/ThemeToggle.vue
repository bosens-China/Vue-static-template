<script setup lang="ts">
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
  <span class="inline-flex">
    <button
      type="button"
      :aria-label="ariaLabel"
      :title="ariaLabel"
      class="theme-toggle inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
      @click="toggleTheme"
    >
      <span v-show="isDark" class="i-lucide-sun text-base" aria-hidden="true"></span>
      <span v-show="!isDark" class="i-lucide-moon text-base" aria-hidden="true"></span>
    </button>
  </span>
</template>

<style scoped>
.theme-toggle {
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }
}
</style>
