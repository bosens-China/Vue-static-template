<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useDark } from '@/composables/useDark'

const { mode, setMode, cycleMode } = useDark()

const isAuto = computed(() => mode.value === 'auto')
const isLight = computed(() => mode.value === 'light')
const isDarkMode = computed(() => mode.value === 'dark')

const mobileAriaLabel = computed(() => {
  if (mode.value === 'auto') return '当前主题：跟随系统，点击切换为浅色模式'
  if (mode.value === 'light') return '当前主题：浅色模式，点击切换为深色模式'
  return '当前主题：深色模式，点击切换为跟随系统'
})

function selectAuto() {
  setMode('auto')
}

function selectLight() {
  setMode('light')
}

function selectDark() {
  setMode('dark')
}
</script>

<template>
  <div class="inline-flex items-center shrink-0">
    <div
      role="group"
      aria-label="主题模式切换"
      class="theme-switcher hidden sm:inline-flex items-center gap-0.5 h-9 p-1 rounded-lg border border-input bg-muted/40"
    >
      <button
        type="button"
        title="跟随系统（Auto）"
        aria-label="跟随系统主题"
        :aria-pressed="isAuto ? 'true' : 'false'"
        class="theme-option inline-flex items-center justify-center w-7 h-7 rounded-md cursor-pointer"
        :class="{ 'is-active': isAuto }"
        @click="selectAuto"
      >
        <span class="i-lucide-monitor text-sm" aria-hidden="true"></span>
      </button>
      <button
        type="button"
        title="浅色模式（Light）"
        aria-label="切换为浅色主题"
        :aria-pressed="isLight ? 'true' : 'false'"
        class="theme-option inline-flex items-center justify-center w-7 h-7 rounded-md cursor-pointer"
        :class="{ 'is-active': isLight }"
        @click="selectLight"
      >
        <span class="i-lucide-sun text-sm" aria-hidden="true"></span>
      </button>
      <button
        type="button"
        title="深色模式（Dark）"
        aria-label="切换为深色主题"
        :aria-pressed="isDarkMode ? 'true' : 'false'"
        class="theme-option inline-flex items-center justify-center w-7 h-7 rounded-md cursor-pointer"
        :class="{ 'is-active': isDarkMode }"
        @click="selectDark"
      >
        <span class="i-lucide-moon text-sm" aria-hidden="true"></span>
      </button>
    </div>

    <button
      type="button"
      :aria-label="mobileAriaLabel"
      :title="mobileAriaLabel"
      class="theme-mobile-btn sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
      @click="cycleMode"
    >
      <span v-show="isAuto" class="i-lucide-monitor text-base" aria-hidden="true"></span>
      <span v-show="isLight" class="i-lucide-sun text-base" aria-hidden="true"></span>
      <span v-show="isDarkMode" class="i-lucide-moon text-base" aria-hidden="true"></span>
    </button>
  </div>
</template>

<style scoped>
.theme-option {
  color: hsl(var(--muted-foreground));
  background: transparent;
  border: 1px solid transparent;

  &:hover {
    color: hsl(var(--foreground));
  }

  &.is-active {
    background-color: hsl(var(--background));
    border-color: hsl(var(--border));
    color: hsl(var(--primary));
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  }
}

.theme-mobile-btn {
  transition:
    border-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }
}
</style>
