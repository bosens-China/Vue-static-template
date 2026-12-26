<script setup lang="ts">
export type LuTimelineVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger'
export type LuTimelineAppearance = 'default' | 'plain'
export type LuTimelineBadgeAppearance = 'subtle' | 'plain'

export interface LuTimelineItem {
  readonly time?: string
  readonly title: string
  readonly description?: string
  readonly badge?: string
  readonly variant?: LuTimelineVariant
  readonly href?: string
}

const {
  items = [],
  compact = false,
  appearance = 'default',
  badgeAppearance,
  ariaLabel = '时间线',
} = defineProps<{
  items?: readonly LuTimelineItem[]
  compact?: boolean
  appearance?: LuTimelineAppearance
  badgeAppearance?: LuTimelineBadgeAppearance
  ariaLabel?: string
}>()
</script>

<template>
  <ol
    class="lu-timeline"
    :class="[
      compact ? 'lu-timeline--compact' : '',
      `lu-timeline--${appearance}`,
      `lu-timeline--badge-${badgeAppearance ?? (appearance === 'plain' ? 'plain' : 'subtle')}`,
    ]"
    :aria-label="ariaLabel"
  >
    <li
      v-for="(item, idx) in items"
      class="lu-timeline-item"
      :class="`lu-timeline-item--${item.variant ?? 'default'}`"
    >
      <div class="lu-timeline-rail" aria-hidden="true">
        <span class="lu-timeline-dot" />
        <span v-if="idx < items.length - 1" class="lu-timeline-line" />
      </div>

      <div class="lu-timeline-content">
        <div class="lu-timeline-meta">
          <time v-if="item.time" class="lu-timeline-time">{{ item.time }}</time>
          <span v-if="item.badge" class="lu-timeline-badge">{{ item.badge }}</span>
        </div>

        <a v-if="item.href" :href="item.href" class="lu-timeline-title lu-timeline-title--link">
          {{ item.title }}
        </a>
        <div v-else class="lu-timeline-title">{{ item.title }}</div>

        <p v-if="item.description" class="lu-timeline-desc">{{ item.description }}</p>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.lu-timeline {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--ui-dark, #4c5161);
}

.lu-timeline-item {
  --_tl-color: var(--ui-dark-gray, #a2a9b6);
  display: flex;
  gap: 14px;
  padding-bottom: var(--lu-timeline-gap, 22px);
  min-width: 0;

  &:last-child {
    padding-bottom: 0;
  }
}

.lu-timeline--compact .lu-timeline-item {
  gap: 10px;
  padding-bottom: 12px;

  &:last-child {
    padding-bottom: 0;
  }
}

.lu-timeline-item--primary {
  --_tl-color: var(--ui-blue, #2a80eb);
}

.lu-timeline-item--success {
  --_tl-color: var(--ui-green, #1cad70);
}

.lu-timeline-item--warning {
  --_tl-color: var(--ui-orange, #f59b00);
}

.lu-timeline-item--danger {
  --_tl-color: var(--ui-red, #eb4646);
}

.lu-timeline-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  width: 14px;
  padding-top: 5px;
}

.lu-timeline-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background-color: var(--_tl-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--_tl-color) 18%, transparent);
  flex-shrink: 0;
}

.lu-timeline--compact .lu-timeline-dot {
  width: 8px;
  height: 8px;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--_tl-color) 16%, transparent);
}

.lu-timeline--plain .lu-timeline-dot {
  box-shadow: none;
}

.lu-timeline-line {
  width: 1.5px;
  flex: 1 1 auto;
  min-height: 14px;
  margin-top: 6px;
  margin-bottom: -19px;
  background-color: var(--ui-border, #d0d0d5);
}

.lu-timeline--compact .lu-timeline-line {
  margin-bottom: -11px;
}

.lu-timeline-content {
  flex: 1 1 auto;
  min-width: 0;
}

.lu-timeline-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 2px;

  &:empty {
    display: none;
  }
}

.lu-timeline-time {
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  color: var(--ui-gray, #767f90);
}

.lu-timeline-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--ui-gray, #767f90);
  background-color: var(--ui-light, #f7f9fa);
  border: 1px solid var(--ui-light-border, #ededef);
}

.lu-timeline-item--primary .lu-timeline-badge {
  color: var(--ui-dark-blue, #0057c3);
  background-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 12%, transparent);
  border-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 28%, transparent);
}

.lu-timeline-item--success .lu-timeline-badge {
  color: #166534;
  background-color: color-mix(in srgb, var(--ui-green, #1cad70) 12%, transparent);
  border-color: color-mix(in srgb, var(--ui-green, #1cad70) 28%, transparent);
}

.lu-timeline-item--warning .lu-timeline-badge {
  color: #92400e;
  background-color: color-mix(in srgb, var(--ui-orange, #f59b00) 14%, transparent);
  border-color: color-mix(in srgb, var(--ui-orange, #f59b00) 32%, transparent);
}

.lu-timeline-item--danger .lu-timeline-badge {
  color: #9f1239;
  background-color: color-mix(in srgb, var(--ui-red, #eb4646) 12%, transparent);
  border-color: color-mix(in srgb, var(--ui-red, #eb4646) 28%, transparent);
}

.lu-timeline--badge-plain .lu-timeline-badge,
.lu-timeline--badge-plain .lu-timeline-item--primary .lu-timeline-badge,
.lu-timeline--badge-plain .lu-timeline-item--success .lu-timeline-badge,
.lu-timeline--badge-plain .lu-timeline-item--warning .lu-timeline-badge,
.lu-timeline--badge-plain .lu-timeline-item--danger .lu-timeline-badge {
  padding: 0;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  font-size: 12px;
  font-weight: 500;
}

:global(html.dark) .lu-timeline-item--success .lu-timeline-badge,
:global([data-lu-theme='dark']) .lu-timeline-item--success .lu-timeline-badge {
  color: #4ade80;
}

:global(html.dark) .lu-timeline-item--warning .lu-timeline-badge,
:global([data-lu-theme='dark']) .lu-timeline-item--warning .lu-timeline-badge {
  color: #fbbf24;
}

:global(html.dark) .lu-timeline-item--danger .lu-timeline-badge,
:global([data-lu-theme='dark']) .lu-timeline-item--danger .lu-timeline-badge {
  color: #fb7185;
}

.lu-timeline-title {
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--ui-heading, #1e2433);
}

.lu-timeline--compact .lu-timeline-title {
  font-size: 13.5px;
  font-weight: 500;
}

.lu-timeline-title--link {
  text-decoration: none;
  transition: color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
    border-radius: 3px;
  }
}

.lu-timeline-desc {
  margin: 4px 0 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
}

.lu-timeline--compact .lu-timeline-desc {
  margin-top: 2px;
  font-size: 12.5px;
}
</style>
