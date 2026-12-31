<script setup lang="ts">
export interface EcosystemSiteItem {
  id: string
  label: string
  desc: string
  href: string
  current: boolean
}

const { label, currentLabel, sites } = defineProps<{
  label: string
  currentLabel: string
  sites: readonly EcosystemSiteItem[]
}>()
</script>

<template>
  <div class="fw-dropdown">
    <button type="button" class="fw-nav-link">
      <span>{{ label }}</span>
      <svg class="fw-svg fw-chevron" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
    <div class="fw-dropdown-bridge">
      <div class="fw-dropdown-menu">
        <a
          v-for="site in sites"
          :key="site.id"
          :href="site.href"
          class="fw-dropdown-item"
          :class="site.current ? 'is-current' : undefined"
          :aria-current="site.current ? 'page' : undefined"
        >
          <span class="fw-dropdown-row">
            <span class="fw-dropdown-name">{{ site.label }}</span>
            <span v-if="site.current" class="fw-dropdown-badge">{{ currentLabel }}</span>
            <svg
              v-else
              class="fw-svg fw-dropdown-ext"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          </span>
          <span class="fw-dropdown-desc">{{ site.desc }}</span>
        </a>
      </div>
    </div>
  </div>
</template>
