<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

const {
  content,
  placement = 'top',
  focusable = false,
} = defineProps<{
  content: string
  placement?: 'top' | 'bottom' | 'left' | 'right'
  focusable?: boolean
}>()

defineSlots<{
  default?: () => unknown
}>()

const tipId = useId()
</script>

<template>
  <span class="lu-tips" :tabindex="focusable ? '0' : undefined" :aria-describedby="tipId">
    <span class="lu-tips-trigger">
      <slot />
    </span>
    <span :id="tipId" role="tooltip" :class="['lu-tips-bubble', `lu-tips-bubble--${placement}`]">{{
      content
    }}</span>
  </span>
</template>

<style scoped>
.lu-tips {
  position: relative;
  display: inline-flex;
  align-items: center;
  outline: none;

  &:hover .lu-tips-bubble,
  &:focus-visible .lu-tips-bubble,
  &:focus-within .lu-tips-bubble {
    opacity: 1;
    visibility: visible;
    transform: var(--_tip-show-transform);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
    border-radius: var(--ui-radius, 4px);
  }
}

.lu-tips-trigger {
  display: inline-flex;
  align-items: center;
}

.lu-tips-bubble {
  --_tip-show-transform: translate(-50%, 0);
  position: absolute;
  z-index: var(--ui-z-index, 100);
  width: max-content;
  max-width: 260px;
  padding: 6px 10px;
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-tip-bg, #2f3542);
  color: var(--ui-tip-text, #ffffff);
  font-size: 12px;
  line-height: 1.5;
  white-space: normal;
  word-break: break-word;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  box-shadow: var(--ui-shadow-sm, 0 2px 8px rgba(15, 23, 42, 0.14));
  transition:
    opacity var(--ui-animate-time, 0.2s) ease,
    transform var(--ui-animate-time, 0.2s) ease,
    visibility var(--ui-animate-time, 0.2s) ease;

  &::after {
    content: '';
    position: absolute;
    width: 8px;
    height: 8px;
    background-color: var(--ui-tip-bg, #2f3542);
    transform: rotate(45deg);
  }
}

.lu-tips-bubble--top {
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translate(-50%, 4px);

  &::after {
    left: 50%;
    bottom: -4px;
    margin-left: -4px;
  }
}

.lu-tips-bubble--bottom {
  top: calc(100% + 8px);
  left: 50%;
  transform: translate(-50%, -4px);

  &::after {
    left: 50%;
    top: -4px;
    margin-left: -4px;
  }
}

.lu-tips-bubble--left {
  --_tip-show-transform: translate(0, -50%);
  right: calc(100% + 8px);
  top: 50%;
  transform: translate(4px, -50%);

  &::after {
    right: -4px;
    top: 50%;
    margin-top: -4px;
  }
}

.lu-tips-bubble--right {
  --_tip-show-transform: translate(0, -50%);
  left: calc(100% + 8px);
  top: 50%;
  transform: translate(-4px, -50%);

  &::after {
    left: -4px;
    top: 50%;
    margin-top: -4px;
  }
}
</style>
