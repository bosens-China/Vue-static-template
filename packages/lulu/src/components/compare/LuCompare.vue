<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'

export type LuCompareTone = 'positive' | 'negative' | 'neutral'

export interface LuCompareColumn {
  readonly title: string
  readonly badge?: string
  readonly tone?: LuCompareTone
  readonly items?: readonly string[]
}

const { left, right } = defineProps<{
  left: LuCompareColumn
  right: LuCompareColumn
}>()

defineSlots<{
  left?: () => unknown
  right?: () => unknown
}>()
</script>

<template>
  <div class="lu-compare">
    <section class="lu-compare-col" :class="`lu-compare-col--${left.tone ?? 'positive'}`">
      <header class="lu-compare-head">
        <div class="lu-compare-title-wrap">
          <span class="lu-compare-icon" aria-hidden="true">
            <LuIcon
              :name="
                (left.tone ?? 'positive') === 'positive'
                  ? 'check-circle'
                  : (left.tone ?? 'positive') === 'negative'
                    ? 'alert-circle'
                    : 'info'
              "
              :size="17"
            />
          </span>
          <h3 class="lu-compare-title">{{ left.title }}</h3>
        </div>
        <span v-if="left.badge" class="lu-compare-badge">{{ left.badge }}</span>
      </header>

      <div class="lu-compare-body">
        <slot name="left">
          <ul v-if="left.items && left.items.length > 0" class="lu-compare-list">
            <li v-for="item in left.items" class="lu-compare-item">
              <span class="lu-compare-bullet" aria-hidden="true">
                <LuIcon
                  :name="
                    (left.tone ?? 'positive') === 'positive'
                      ? 'check'
                      : (left.tone ?? 'positive') === 'negative'
                        ? 'x'
                        : 'arrow-right'
                  "
                  :size="14"
                />
              </span>
              <span class="lu-compare-text">{{ item }}</span>
            </li>
          </ul>
        </slot>
      </div>
    </section>

    <section class="lu-compare-col" :class="`lu-compare-col--${right.tone ?? 'negative'}`">
      <header class="lu-compare-head">
        <div class="lu-compare-title-wrap">
          <span class="lu-compare-icon" aria-hidden="true">
            <LuIcon
              :name="
                (right.tone ?? 'negative') === 'positive'
                  ? 'check-circle'
                  : (right.tone ?? 'negative') === 'negative'
                    ? 'alert-circle'
                    : 'info'
              "
              :size="17"
            />
          </span>
          <h3 class="lu-compare-title">{{ right.title }}</h3>
        </div>
        <span v-if="right.badge" class="lu-compare-badge">{{ right.badge }}</span>
      </header>

      <div class="lu-compare-body">
        <slot name="right">
          <ul v-if="right.items && right.items.length > 0" class="lu-compare-list">
            <li v-for="item in right.items" class="lu-compare-item">
              <span class="lu-compare-bullet" aria-hidden="true">
                <LuIcon
                  :name="
                    (right.tone ?? 'negative') === 'positive'
                      ? 'check'
                      : (right.tone ?? 'negative') === 'negative'
                        ? 'x'
                        : 'arrow-right'
                  "
                  :size="14"
                />
              </span>
              <span class="lu-compare-text">{{ item }}</span>
            </li>
          </ul>
        </slot>
      </div>
    </section>
  </div>
</template>

<style scoped>
.lu-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--lu-compare-gap, 16px);
}

.lu-compare-col {
  --_cmp-accent: var(--ui-gray, #767f90);
  --_cmp-ink: var(--ui-heading, #1e2433);
  --_cmp-bg: var(--ui-light, #f7f9fa);
  --_cmp-border: var(--ui-border, #d0d0d5);
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--_cmp-border);
  border-radius: var(--lu-compare-radius, calc(var(--ui-radius, 4px) + 6px));
  background-color: var(--ui-white, #ffffff);
  overflow: hidden;
}

.lu-compare-col--positive {
  --_cmp-accent: #15803d;
  --_cmp-ink: #166534;
  --_cmp-bg: color-mix(in srgb, var(--ui-green, #1cad70) 8%, var(--ui-white, #ffffff));
  --_cmp-border: color-mix(in srgb, var(--ui-green, #1cad70) 32%, var(--ui-border, #d0d0d5));
}

.lu-compare-col--negative {
  --_cmp-accent: #be123c;
  --_cmp-ink: #9f1239;
  --_cmp-bg: color-mix(in srgb, var(--ui-red, #eb4646) 7%, var(--ui-white, #ffffff));
  --_cmp-border: color-mix(in srgb, var(--ui-red, #eb4646) 30%, var(--ui-border, #d0d0d5));
}

.lu-compare-col--neutral {
  --_cmp-accent: var(--ui-blue, #2a80eb);
  --_cmp-ink: var(--ui-heading, #1e2433);
  --_cmp-bg: var(--ui-light, #f7f9fa);
  --_cmp-border: var(--ui-border, #d0d0d5);
}

:global(html.dark) .lu-compare-col--positive,
:global([data-lu-theme='dark']) .lu-compare-col--positive {
  --_cmp-accent: #4ade80;
  --_cmp-ink: #86efac;
  --_cmp-bg: rgba(20, 83, 45, 0.24);
  --_cmp-border: rgba(34, 197, 94, 0.34);
}

:global(html.dark) .lu-compare-col--negative,
:global([data-lu-theme='dark']) .lu-compare-col--negative {
  --_cmp-accent: #fb7185;
  --_cmp-ink: #fda4af;
  --_cmp-bg: rgba(136, 19, 55, 0.24);
  --_cmp-border: rgba(244, 63, 94, 0.34);
}

:global(html.dark) .lu-compare-col--neutral,
:global([data-lu-theme='dark']) .lu-compare-col--neutral {
  --_cmp-accent: #60a5fa;
  --_cmp-ink: #e4e4e7;
  --_cmp-bg: #16161a;
  --_cmp-border: #27272a;
}

.lu-compare-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  background-color: var(--_cmp-bg);
  border-bottom: 1px solid var(--_cmp-border);
}

.lu-compare-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.lu-compare-icon {
  display: inline-flex;
  align-items: center;
  color: var(--_cmp-accent);
  flex-shrink: 0;
}

.lu-compare-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
}

.lu-compare-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--_cmp-ink);
  background-color: color-mix(in srgb, var(--_cmp-accent) 14%, transparent);
  flex-shrink: 0;
}

.lu-compare-body {
  padding: 16px;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}

.lu-compare-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lu-compare-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.lu-compare-bullet {
  display: inline-flex;
  align-items: center;
  margin-top: 4px;
  color: var(--_cmp-accent);
  flex-shrink: 0;
}

.lu-compare-text {
  min-width: 0;
}

@media (max-width: 720px) {
  .lu-compare {
    grid-template-columns: 1fr;
  }
}
</style>
