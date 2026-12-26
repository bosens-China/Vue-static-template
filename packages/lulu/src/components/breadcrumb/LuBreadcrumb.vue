<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuBreadcrumbItem } from '../../../dist/types.js'

export type { LuBreadcrumbItem }

const {
  items = [],
  separator = '/',
  ariaLabel = '面包屑导航',
} = defineProps<{
  items?: readonly LuBreadcrumbItem[]
  separator?: string
  ariaLabel?: string
}>()
</script>

<template>
  <nav class="lu-breadcrumb" :aria-label="ariaLabel">
    <ol class="lu-breadcrumb-list">
      <li v-for="(item, idx) in items" class="lu-breadcrumb-item">
        <a v-if="item.href && idx < items.length - 1" :href="item.href" class="lu-breadcrumb-link">
          {{ item.label }}
        </a>
        <span
          v-else
          class="lu-breadcrumb-current"
          :aria-current="idx === items.length - 1 ? 'page' : undefined"
        >
          {{ item.label }}
        </span>
        <span v-if="idx < items.length - 1" class="lu-breadcrumb-sep" aria-hidden="true">
          <LuIcon v-if="separator === 'chevron'" name="chevron-right" :size="13" />
          <template v-else>{{ separator }}</template>
        </span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.lu-breadcrumb {
  font-size: 13px;
  line-height: 1.5;
  color: var(--ui-gray, #767f90);
}

.lu-breadcrumb-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lu-breadcrumb-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lu-breadcrumb-link {
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  transition: color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    color: var(--ui-blue, #2a80eb);
  }
}

.lu-breadcrumb-current {
  color: var(--ui-heading, #1e2433);
  font-weight: 500;
}

.lu-breadcrumb-sep {
  display: inline-flex;
  align-items: center;
  color: var(--ui-dark-gray, #a2a9b6);
}
</style>
