<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'

export interface LuPagerLink {
  title: string
  href: string
  label?: string
  description?: string
}

const {
  prev = null,
  next = null,
  prevLabel = '上一篇',
  nextLabel = '下一篇',
  prerender = true,
  ariaLabel = '上下篇导航',
} = defineProps<{
  prev?: LuPagerLink | null
  next?: LuPagerLink | null
  prevLabel?: string
  nextLabel?: string
  prerender?: boolean
  ariaLabel?: string
}>()
</script>

<template>
  <nav v-if="prev || next" class="lu-pager" :aria-label="ariaLabel">
    <a v-if="prev" :href="prev.href" class="lu-pager-card lu-pager-card--prev">
      <span class="lu-pager-meta">
        <LuIcon name="arrow-left" :size="14" />
        <span>{{ prev.label ?? prevLabel }}</span>
      </span>
      <span class="lu-pager-title">{{ prev.title }}</span>
      <span v-if="prev.description" class="lu-pager-desc">{{ prev.description }}</span>
    </a>
    <span v-else class="lu-pager-spacer" aria-hidden="true"></span>

    <a
      v-if="next"
      :href="next.href"
      :data-prerender="prerender ? 'eager' : undefined"
      class="lu-pager-card lu-pager-card--next"
    >
      <span class="lu-pager-meta">
        <span>{{ next.label ?? nextLabel }}</span>
        <LuIcon name="arrow-right" :size="14" />
      </span>
      <span class="lu-pager-title">{{ next.title }}</span>
      <span v-if="next.description" class="lu-pager-desc">{{ next.description }}</span>
    </a>
  </nav>
</template>

<style scoped>
.lu-pager {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--lu-pager-gap, 16px);
  width: 100%;
  box-sizing: border-box;
}

.lu-pager-spacer {
  display: block;
}

.lu-pager-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: var(--lu-pager-padding, 16px 18px);
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-pager-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  text-decoration: none;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    border-color: var(--ui-blue, #2a80eb);
    box-shadow: var(--ui-shadow-sm, 0 2px 8px rgba(15, 23, 42, 0.08));
  }

  &:hover .lu-pager-title {
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }
}

.lu-pager-card--prev {
  align-items: flex-start;
  text-align: left;
}

.lu-pager-card--next {
  align-items: flex-end;
  text-align: right;
}

.lu-pager-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
}

.lu-pager-title {
  max-width: 100%;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--ui-animate-time, 0.2s) ease;
}

.lu-pager-desc {
  max-width: 100%;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ui-gray, #767f90);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .lu-pager {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .lu-pager-spacer {
    display: none;
  }
}
</style>
