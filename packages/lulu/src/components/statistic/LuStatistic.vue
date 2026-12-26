<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'

export type LuStatisticVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger'
export type LuStatisticTrend = 'up' | 'down' | 'neutral'
export type LuStatisticAppearance = 'card' | 'subtle' | 'plain'
export type LuStatisticTrendAppearance = 'subtle' | 'plain'

const {
  label = '',
  value = '',
  prefix = '',
  suffix = '',
  trend,
  trendText = '',
  description = '',
  variant = 'default',
  appearance,
  trendAppearance,
  bordered = true,
  align = 'left',
} = defineProps<{
  label?: string
  value?: string | number
  prefix?: string
  suffix?: string
  trend?: LuStatisticTrend
  trendText?: string
  description?: string
  variant?: LuStatisticVariant
  appearance?: LuStatisticAppearance
  trendAppearance?: LuStatisticTrendAppearance
  bordered?: boolean
  align?: 'left' | 'center'
}>()

defineSlots<{
  prefix?: () => unknown
  suffix?: () => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <div
    class="lu-stat"
    :class="[
      `lu-stat--${variant}`,
      `lu-stat--align-${align}`,
      `lu-stat--${appearance ?? (bordered ? 'card' : 'subtle')}`,
      (appearance ?? (bordered ? 'card' : 'subtle')) === 'card'
        ? 'lu-stat--bordered'
        : (appearance ?? (bordered ? 'card' : 'subtle')) === 'subtle'
          ? 'lu-stat--borderless'
          : '',
    ]"
  >
    <div v-if="label" class="lu-stat-label">{{ label }}</div>

    <div class="lu-stat-value-row">
      <span class="lu-stat-prefix"><slot name="prefix">{{ prefix }}</slot></span>
      <span class="lu-stat-value">{{ value }}</span>
      <span class="lu-stat-suffix"><slot name="suffix">{{ suffix }}</slot></span>
    </div>

    <div v-if="trendText || description" class="lu-stat-meta">
      <span
        v-if="trendText"
        class="lu-stat-trend"
        :class="[
          `lu-stat-trend--${trend ?? 'neutral'}`,
          `lu-stat-trend--${trendAppearance ?? ((appearance ?? (bordered ? 'card' : 'subtle')) === 'plain' ? 'plain' : 'subtle')}`,
        ]"
      >
        <LuIcon v-if="trend === 'up'" name="arrow-up" :size="12" />
        <LuIcon
          v-else-if="trend === 'down'"
          name="arrow-up"
          :size="12"
          class="lu-stat-trend-down-icon"
        />
        <span class="lu-stat-trend-text">{{ trendText }}</span>
      </span>
      <span v-if="description" class="lu-stat-desc">{{ description }}</span>
    </div>

    <div class="lu-stat-footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.lu-stat {
  --_stat-accent: var(--ui-heading, #1e2433);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: var(--lu-stat-padding, 20px);
  border-radius: var(--lu-stat-radius, calc(var(--ui-radius, 4px) + 6px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
}

.lu-stat--card,
.lu-stat--bordered {
  border: 1px solid var(--ui-border, #d0d0d5);
}

.lu-stat--subtle,
.lu-stat--borderless {
  border: 0;
  background-color: var(--ui-light, #f7f9fa);
}

.lu-stat--plain {
  border: 0;
  border-radius: 0;
  padding: var(--lu-stat-padding, 0);
  background-color: transparent;
}

.lu-stat--align-center {
  align-items: center;
  text-align: center;
}

.lu-stat--primary {
  --_stat-accent: var(--ui-blue, #2a80eb);
}

.lu-stat--success {
  --_stat-accent: var(--ui-green, #1cad70);
}

.lu-stat--warning {
  --_stat-accent: var(--ui-orange, #f59b00);
}

.lu-stat--danger {
  --_stat-accent: var(--ui-red, #eb4646);
}

.lu-stat-label {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--ui-gray, #767f90);
}

.lu-stat-value-row {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  line-height: 1.15;
  color: var(--_stat-accent);
}

.lu-stat--align-center .lu-stat-value-row {
  justify-content: center;
}

.lu-stat-value {
  font-family: var(--ui-font-display, var(--ui-font-sans, system-ui, sans-serif));
  font-size: var(--lu-stat-value-size, 32px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: var(--_stat-accent);
}

.lu-stat-prefix,
.lu-stat-suffix {
  display: inline-flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);

  &:empty {
    display: none;
  }
}

.lu-stat-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.4;
}

.lu-stat--align-center .lu-stat-meta {
  justify-content: center;
}

.lu-stat-trend {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--ui-gray, #767f90);
  background-color: var(--ui-light, #f7f9fa);
}

.lu-stat-trend--up {
  color: #166534;
  background-color: color-mix(in srgb, var(--ui-green, #1cad70) 13%, transparent);
}

.lu-stat-trend--down {
  color: #9f1239;
  background-color: color-mix(in srgb, var(--ui-red, #eb4646) 12%, transparent);
}

.lu-stat-trend.lu-stat-trend--plain {
  padding: 0;
  border-radius: 0;
  background-color: transparent;
  font-weight: 500;
}

:global(html.dark) .lu-stat-trend--up,
:global([data-lu-theme='dark']) .lu-stat-trend--up {
  color: #4ade80;
}

:global(html.dark) .lu-stat-trend--down,
:global([data-lu-theme='dark']) .lu-stat-trend--down {
  color: #fb7185;
}

.lu-stat-trend-down-icon {
  transform: rotate(180deg);
}

.lu-stat-desc {
  color: var(--ui-gray, #767f90);
}

.lu-stat-footer {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--ui-light-border, #ededef);
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);

  &:empty {
    display: none;
  }
}
</style>
