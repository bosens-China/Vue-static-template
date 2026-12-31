<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { initDocInteractions } from '@/utils/doc-copy.js'
import { syncColorModeStorageListener, toggleSiteColorMode } from '@/utils/theme-sync.js'

const { localeSwitchHref, switchLocaleLabel, switchLocaleAria, toggleThemeAria, githubHref } =
  defineProps<{
    localeSwitchHref: string
    switchLocaleLabel: string
    switchLocaleAria: string
    toggleThemeAria: string
    githubHref: string
  }>()

function handleToggleTheme() {
  toggleSiteColorMode()
}

if (typeof window !== 'undefined') {
  initDocInteractions()
  syncColorModeStorageListener()
}
</script>

<template>
  <span class="lulu-shell-actions">
    <a :href="localeSwitchHref" class="lulu-tool-btn" :aria-label="switchLocaleAria">
      {{ switchLocaleLabel }}
    </a>

    <button
      type="button"
      class="lulu-tool-btn"
      :aria-label="toggleThemeAria"
      @click="handleToggleTheme"
    >
      <span class="lulu-icon-sun" aria-hidden="true">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      </span>
      <span class="lulu-icon-moon" aria-hidden="true">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      </span>
    </button>

    <a
      :href="githubHref"
      target="_blank"
      rel="noopener noreferrer"
      class="lulu-tool-btn"
      aria-label="GitHub"
    >
      <LuIcon name="github" :size="18" />
    </a>
  </span>
</template>
