<script setup lang="ts">
export interface SidebarLinkItem {
  label: string
  href: string
  active: boolean
  external?: boolean
}

export interface SidebarGroup {
  title: string
  open?: boolean
  items: readonly SidebarLinkItem[]
}

const { groups } = defineProps<{
  groups: readonly SidebarGroup[]
}>()
</script>

<template>
  <details
    v-for="group in groups"
    :key="group.title"
    class="fw-sb-group"
    :open="group.open !== false"
  >
    <summary class="fw-sb-summary">
      <span>{{ group.title }}</span>
      <svg
        class="fw-svg fw-sb-chevron"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </summary>
    <ul class="fw-sb-list">
      <li v-for="item in group.items" :key="item.href">
        <a
          :href="item.href"
          class="fw-sb-link"
          :class="item.active ? 'is-active' : undefined"
          :aria-current="item.active ? 'page' : undefined"
        >
          <span class="fw-sb-link-text">{{ item.label }}</span>
          <svg
            v-if="item.external"
            class="fw-svg"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M7 17 17 7M7 7h10v10" />
          </svg>
        </a>
      </li>
    </ul>
  </details>
</template>
