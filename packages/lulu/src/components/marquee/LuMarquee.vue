<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

export interface LuMarqueeItem {
  readonly label: string
  readonly subtitle?: string
  readonly badge?: string
  readonly icon?: LuIconName
  readonly href?: string
}

const {
  items = [],
  speed = 28,
  direction = 'left',
  pauseOnHover = true,
  fadeEdges = true,
  gap = 16,
  ariaLabel = '无缝滚动展示带',
} = defineProps<{
  items?: readonly LuMarqueeItem[]
  speed?: number
  direction?: 'left' | 'right'
  pauseOnHover?: boolean
  fadeEdges?: boolean
  gap?: number
  ariaLabel?: string
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <div
    class="lu-marquee"
    :class="[
      pauseOnHover ? 'lu-marquee--pause' : '',
      fadeEdges ? 'lu-marquee--fade' : '',
      direction === 'right' ? 'lu-marquee--reverse' : '',
    ]"
    :style="`--_mq-duration: ${speed}s; --_mq-gap: ${gap}px;`"
    role="region"
    :aria-label="ariaLabel"
  >
    <div class="lu-marquee-track">
      <div class="lu-marquee-group">
        <template v-if="items.length > 0">
          <a
            v-for="item in items"
            :href="item.href || undefined"
            class="lu-marquee-card"
            :class="item.href ? 'lu-marquee-card--link' : ''"
          >
            <span v-if="item.icon" class="lu-marquee-icon" aria-hidden="true">
              <LuIcon :name="item.icon" :size="16" />
            </span>
            <span class="lu-marquee-copy">
              <span class="lu-marquee-label">{{ item.label }}</span>
              <span v-if="item.subtitle" class="lu-marquee-sub">{{ item.subtitle }}</span>
            </span>
            <span v-if="item.badge" class="lu-marquee-badge">{{ item.badge }}</span>
          </a>
        </template>
        <slot v-else />
      </div>

      <div class="lu-marquee-group lu-marquee-group--dup" aria-hidden="true" inert>
        <template v-if="items.length > 0">
          <span v-for="item in items" class="lu-marquee-card">
            <span v-if="item.icon" class="lu-marquee-icon">
              <LuIcon :name="item.icon" :size="16" />
            </span>
            <span class="lu-marquee-copy">
              <span class="lu-marquee-label">{{ item.label }}</span>
              <span v-if="item.subtitle" class="lu-marquee-sub">{{ item.subtitle }}</span>
            </span>
            <span v-if="item.badge" class="lu-marquee-badge">{{ item.badge }}</span>
          </span>
        </template>
        <slot v-else />
      </div>
    </div>
  </div>
</template>

<style scoped>
.lu-marquee {
  --_mq-duration: 28s;
  --_mq-gap: 16px;
  position: relative;
  width: 100%;
  overflow: hidden;
}

.lu-marquee--fade {
  -webkit-mask-image: linear-gradient(
    to right,
    transparent 0%,
    #000 8%,
    #000 92%,
    transparent 100%
  );
  mask-image: linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%);
}

.lu-marquee-track {
  display: flex;
  width: max-content;
  will-change: transform;
  animation: lu-marquee-scroll var(--_mq-duration) linear infinite;
}

.lu-marquee--reverse .lu-marquee-track {
  animation-direction: reverse;
}

.lu-marquee--pause:hover .lu-marquee-track,
.lu-marquee--pause:focus-within .lu-marquee-track {
  animation-play-state: paused;
}

.lu-marquee-group {
  display: flex;
  flex-shrink: 0;
  align-items: stretch;
  gap: var(--_mq-gap);
  padding-right: var(--_mq-gap);
}

.lu-marquee-card {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-marquee-radius, calc(var(--ui-radius, 4px) + 6px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-heading, #1e2433);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: border-color var(--ui-animate-time, 0.2s) ease;
}

.lu-marquee-card--link:hover {
  border-color: var(--ui-blue, #2a80eb);
}

.lu-marquee-card--link:focus-visible {
  outline: 2px solid var(--ui-blue, #2a80eb);
  outline-offset: 2px;
}

.lu-marquee-icon {
  display: inline-flex;
  align-items: center;
  color: var(--ui-blue, #2a80eb);
  flex-shrink: 0;
}

.lu-marquee-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  line-height: 1.3;
}

.lu-marquee-label {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.lu-marquee-sub {
  font-size: 11.5px;
  color: var(--ui-gray, #767f90);
}

.lu-marquee-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);
  background-color: var(--ui-light, #f7f9fa);
  border: 1px solid var(--ui-light-border, #ededef);
}

@keyframes lu-marquee-scroll {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .lu-marquee {
    overflow-x: auto;
    -webkit-mask-image: none;
    mask-image: none;
  }

  .lu-marquee-track {
    animation: none;
    will-change: auto;
  }

  .lu-marquee-group--dup {
    display: none;
  }
}
</style>
