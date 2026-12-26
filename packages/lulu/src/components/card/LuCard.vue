<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

const {
  title = '',
  subtitle = '',
  padding = 'md',
  bordered = true,
  hoverable = false,
  href = '',
  target = '',
  rel = '',
  icon,
  badge = '',
} = defineProps<{
  title?: string
  subtitle?: string
  padding?: 'none' | 'sm' | 'md' | 'lg'
  bordered?: boolean
  hoverable?: boolean
  href?: string
  target?: '_self' | '_blank' | '_parent' | '_top'
  rel?: string
  icon?: LuIconName
  badge?: string
}>()

defineSlots<{
  cover?: () => unknown
  header?: () => unknown
  extra?: () => unknown
  default?: () => unknown
  footer?: () => unknown
}>()
</script>

<template>
  <a
    v-if="href"
    :href="href"
    :target="target || undefined"
    :rel="rel || (target === '_blank' ? 'noopener noreferrer' : undefined)"
    class="lu-card lu-card--link"
    :class="[
      bordered ? 'lu-card--bordered' : 'lu-card--borderless',
      hoverable ? 'lu-card--hoverable' : '',
      `lu-card--pad-${padding}`,
    ]"
  >
    <div v-if="$slots.cover" class="lu-card-cover"><slot name="cover" /></div>

    <div v-if="$slots.header || $slots.extra" class="lu-card-header">
      <div v-if="$slots.header" class="lu-card-head-main">
        <slot name="header" />
      </div>
      <div v-else-if="icon" class="lu-card-head-main">
        <div class="lu-card-title-row">
          <span class="lu-card-icon" aria-hidden="true"><LuIcon :name="icon" :size="18" /></span>
          <h3 v-if="title" class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-else-if="title || subtitle" class="lu-card-head-main">
        <div v-if="title" class="lu-card-title-row">
          <h3 class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.extra" class="lu-card-extra">
        <slot name="extra" />
      </div>
      <div v-else-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </div>
    <div v-else-if="icon" class="lu-card-header">
      <div class="lu-card-head-main">
        <div class="lu-card-title-row">
          <span class="lu-card-icon" aria-hidden="true"><LuIcon :name="icon" :size="18" /></span>
          <h3 v-if="title" class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </div>
    <div v-else-if="title || subtitle || badge" class="lu-card-header">
      <div v-if="title || subtitle" class="lu-card-head-main">
        <div v-if="title" class="lu-card-title-row">
          <h3 class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </div>

    <div v-if="$slots.default" class="lu-card-body">
      <slot />
    </div>

    <div v-if="$slots.footer" class="lu-card-footer">
      <slot name="footer" />
    </div>
  </a>

  <section
    v-else
    class="lu-card"
    :class="[
      bordered ? 'lu-card--bordered' : 'lu-card--borderless',
      hoverable ? 'lu-card--hoverable' : '',
      `lu-card--pad-${padding}`,
    ]"
  >
    <div v-if="$slots.cover" class="lu-card-cover"><slot name="cover" /></div>

    <header v-if="$slots.header || $slots.extra" class="lu-card-header">
      <div v-if="$slots.header" class="lu-card-head-main">
        <slot name="header" />
      </div>
      <div v-else-if="icon" class="lu-card-head-main">
        <div class="lu-card-title-row">
          <span class="lu-card-icon" aria-hidden="true"><LuIcon :name="icon" :size="18" /></span>
          <h3 v-if="title" class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-else-if="title || subtitle" class="lu-card-head-main">
        <div v-if="title" class="lu-card-title-row">
          <h3 class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.extra" class="lu-card-extra">
        <slot name="extra" />
      </div>
      <div v-else-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </header>
    <header v-else-if="icon" class="lu-card-header">
      <div class="lu-card-head-main">
        <div class="lu-card-title-row">
          <span class="lu-card-icon" aria-hidden="true"><LuIcon :name="icon" :size="18" /></span>
          <h3 v-if="title" class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </header>
    <header v-else-if="title || subtitle || badge" class="lu-card-header">
      <div v-if="title || subtitle" class="lu-card-head-main">
        <div v-if="title" class="lu-card-title-row">
          <h3 class="lu-card-title">{{ title }}</h3>
        </div>
        <p v-if="subtitle" class="lu-card-subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="badge" class="lu-card-extra">
        <span class="lu-card-badge">{{ badge }}</span>
      </div>
    </header>

    <div v-if="$slots.default" class="lu-card-body">
      <slot />
    </div>

    <footer v-if="$slots.footer" class="lu-card-footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped>
.lu-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--lu-card-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  overflow: hidden;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    box-shadow var(--ui-animate-time, 0.2s) ease;
}

.lu-card--bordered {
  border: 1px solid var(--ui-border, #d0d0d5);
}

.lu-card--borderless {
  border: 0;
  background-color: var(--ui-light, #f7f9fa);
}

.lu-card--link {
  text-decoration: none;
  cursor: pointer;

  &:hover {
    border-color: var(--ui-blue, #2a80eb);
    box-shadow: var(--ui-shadow-sm, 0 2px 8px rgba(15, 23, 42, 0.08));
  }

  &:hover .lu-card-title {
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }
}

.lu-card--hoverable:hover {
  border-color: var(--ui-blue, #2a80eb);
  box-shadow: var(--ui-shadow-sm, 0 2px 8px rgba(15, 23, 42, 0.08));
}

.lu-card-cover {
  overflow: hidden;
  background-color: var(--ui-light, #f7f9fa);

  & :deep(img) {
    display: block;
    width: 100%;
    height: auto;
    object-fit: cover;
  }
}

.lu-card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
}

.lu-card-head-main {
  flex: 1 1 160px;
  min-width: 0;
}

.lu-card-title-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.lu-card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  height: 21px;
  color: var(--ui-blue, #2a80eb);
}

.lu-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
  transition: color var(--ui-animate-time, 0.2s) ease;
}

.lu-card-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ui-gray, #767f90);
}

.lu-card-extra {
  flex-shrink: 0;
  max-width: 100%;
}

.lu-card-badge {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--ui-blue, #2a80eb) 28%, transparent);
  background-color: var(
    --ui-list-selected,
    color-mix(in srgb, var(--ui-blue, #2a80eb) 14%, transparent)
  );
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--ui-dark-blue, var(--ui-blue, #2a80eb));
  white-space: nowrap;
}

.lu-card-body {
  flex: 1 1 auto;
}

.lu-card--pad-none .lu-card-body {
  padding: 0;
}

.lu-card--pad-sm .lu-card-body {
  padding: var(--lu-card-padding, 14px 16px);
}

.lu-card--pad-md .lu-card-body {
  padding: var(--lu-card-padding, 20px);
}

.lu-card--pad-lg .lu-card-body {
  padding: var(--lu-card-padding, 26px 28px);
}

.lu-card-footer {
  padding: 12px 20px;
  border-top: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
</style>
