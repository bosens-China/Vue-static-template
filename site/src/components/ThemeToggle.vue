<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import { useColorMode, type LuColorMode } from '@vue-static-template/lulu/composables/useColorMode'
import type { LuSegmentedOption } from '@vue-static-template/lulu/types'

const { mode, setMode, toggleMode } = useColorMode()

const themeOptions: readonly LuSegmentedOption[] = [
  { value: 'auto', label: '自动', icon: 'monitor' },
  { value: 'light', label: '浅色', icon: 'sun' },
  { value: 'dark', label: '深色', icon: 'moon' },
]

const mobileAriaLabel = computed(() => {
  if (mode.value === 'auto') return '当前主题：跟随系统，点击切换为浅色模式'
  if (mode.value === 'light') return '当前主题：浅色模式，点击切换为深色模式'
  return '当前主题：深色模式，点击切换为跟随系统'
})

function handleModeChange(next: string) {
  if (next === 'auto' || next === 'light' || next === 'dark') {
    setMode(next as LuColorMode)
  }
}
</script>

<template>
  <div class="theme-toggle">
    <div class="theme-toggle-desktop">
      <LuSegmented
        size="sm"
        :options="themeOptions"
        :modelValue="mode"
        ariaLabel="主题模式切换"
        @change="handleModeChange"
      />
    </div>

    <div class="theme-toggle-mobile">
      <LuButton
        size="sm"
        iconOnly
        variant="default"
        :ariaLabel="mobileAriaLabel"
        @click="toggleMode"
      >
        <template #icon>
          <span class="theme-icon-wrap theme-icon-wrap--auto" aria-hidden="true">
            <LuIcon name="monitor" :size="15" />
          </span>
          <span class="theme-icon-wrap theme-icon-wrap--light" aria-hidden="true">
            <LuIcon name="sun" :size="15" />
          </span>
          <span class="theme-icon-wrap theme-icon-wrap--dark" aria-hidden="true">
            <LuIcon name="moon" :size="15" />
          </span>
        </template>
      </LuButton>
    </div>
  </div>
</template>

<style scoped>
.theme-toggle {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.theme-toggle-desktop {
  display: inline-flex;
  align-items: center;
}

.theme-toggle-desktop :deep(.lu-segmented) {
  --lu-segmented-height: 34px;
}

.theme-toggle-mobile {
  display: none;
  align-items: center;
}

.theme-icon-wrap {
  display: none;
  align-items: center;
  justify-content: center;
}

:global(html:not([data-theme-mode])) .theme-icon-wrap--auto,
:global(html[data-theme-mode='auto']) .theme-icon-wrap--auto,
:global(html[data-theme-mode='light']) .theme-icon-wrap--light,
:global(html[data-theme-mode='dark']) .theme-icon-wrap--dark {
  display: inline-flex;
}

@media (max-width: 768px) {
  .theme-toggle-desktop {
    display: none;
  }

  .theme-toggle-mobile {
    display: inline-flex;
  }
}
</style>
