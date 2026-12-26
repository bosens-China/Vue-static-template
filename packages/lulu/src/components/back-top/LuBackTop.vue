<script setup lang="ts">
import { ref, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'

const {
  visibilityHeight = 320,
  right = 24,
  bottom = 24,
  label = '返回顶部',
  showText = false,
} = defineProps<{
  visibilityHeight?: number
  right?: number | string
  bottom?: number | string
  label?: string
  showText?: boolean
}>()

const visible = ref(false)

function scrollToTop() {
  if (typeof window === 'undefined') {
    return
  }
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({
    top: 0,
    behavior: reduceMotion ? 'auto' : 'smooth',
  })
}

watchEffect((onCleanup) => {
  if (typeof window === 'undefined') {
    return
  }
  const update = () => {
    visible.value = window.scrollY >= visibilityHeight
  }
  update()
  window.addEventListener('scroll', update, { passive: true })
  onCleanup(() => {
    window.removeEventListener('scroll', update)
  })
})
</script>

<template>
  <button
    type="button"
    class="lu-back-top"
    :class="[visible ? 'lu-back-top--visible' : '', showText ? 'lu-back-top--with-text' : '']"
    :style="`--_bt-right: ${typeof right === 'number' ? `${right}px` : right}; --_bt-bottom: ${typeof bottom === 'number' ? `${bottom}px` : bottom};`"
    :aria-label="label"
    :aria-hidden="visible ? undefined : 'true'"
    :tabindex="visible ? 0 : -1"
    @click="scrollToTop"
  >
    <LuIcon name="arrow-up" :size="18" />
    <span v-if="showText" class="lu-back-top-text">{{ label }}</span>
  </button>
</template>

<style scoped>
.lu-back-top {
  --_bt-right: 24px;
  --_bt-bottom: 24px;
  position: fixed;
  right: var(--_bt-right);
  bottom: var(--_bt-bottom);
  z-index: var(--lu-back-top-z-index, calc(var(--ui-z-index, 100) + 10));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: var(--lu-back-top-size, 40px);
  height: var(--lu-back-top-size, 40px);
  padding: 0;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-back-top-radius, 999px);
  background-color: color-mix(in srgb, var(--ui-white, #ffffff) 94%, transparent);
  color: var(--ui-heading, #1e2433);
  box-shadow: var(--ui-shadow-md, 0 10px 28px rgba(9, 9, 11, 0.12));
  backdrop-filter: blur(8px);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  transform: translateY(10px);
  pointer-events: none;
  transition:
    opacity var(--ui-animate-time, 0.2s) ease,
    transform var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease,
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease,
    visibility var(--ui-animate-time, 0.2s) ease;

  &:hover {
    border-color: var(--ui-blue, #2a80eb);
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }
}

.lu-back-top--visible {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  pointer-events: auto;
}

.lu-back-top--with-text {
  width: auto;
  padding: 0 14px;
}

.lu-back-top-text {
  white-space: nowrap;
}

:global(html.dark) .lu-back-top,
:global([data-lu-theme='dark']) .lu-back-top {
  background-color: color-mix(in srgb, var(--ui-heading, #fafafa) 11%, var(--ui-white, #111113));
  border-color: var(--ui-dark-border, #3f3f46);
  color: var(--ui-heading, #fafafa);
  box-shadow:
    0 8px 24px rgba(0, 0, 0, 0.65),
    0 0 0 1px rgba(255, 255, 255, 0.08);
}

:global(html.dark) .lu-back-top:hover,
:global([data-lu-theme='dark']) .lu-back-top:hover {
  background-color: color-mix(in srgb, var(--ui-heading, #fafafa) 16%, var(--ui-white, #111113));
  border-color: var(--ui-blue, #3b82f6);
  color: var(--ui-blue, #3b82f6);
}

@media (prefers-reduced-motion: reduce) {
  .lu-back-top {
    transform: none;
    transition: none;
  }
}
</style>
