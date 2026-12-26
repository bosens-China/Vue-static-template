<script setup lang="ts">
const {
  height = '',
  maxHeight = '',
  axis = 'y',
  size = 'thin',
  always = false,
  overscroll = 'contain',
  tag = 'div',
  ariaLabel = '',
} = defineProps<{
  height?: string
  maxHeight?: string
  axis?: 'y' | 'x' | 'both'
  size?: 'thin' | 'md'
  always?: boolean
  overscroll?: 'auto' | 'contain'
  tag?: 'div' | 'nav' | 'section' | 'aside'
  ariaLabel?: string
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <nav
    v-if="tag === 'nav'"
    class="lu-scrollbar"
    :class="[
      `lu-scrollbar--${axis}`,
      `lu-scrollbar--${size}`,
      always ? 'lu-scrollbar--always' : '',
      overscroll === 'contain' ? 'lu-scrollbar--contain' : '',
    ]"
    :style="
      [height ? `height: ${height}` : '', maxHeight ? `max-height: ${maxHeight}` : '']
        .filter(Boolean)
        .join('; ') || undefined
    "
    :aria-label="ariaLabel || undefined"
  >
    <slot />
  </nav>
  <section
    v-else-if="tag === 'section'"
    class="lu-scrollbar"
    :class="[
      `lu-scrollbar--${axis}`,
      `lu-scrollbar--${size}`,
      always ? 'lu-scrollbar--always' : '',
      overscroll === 'contain' ? 'lu-scrollbar--contain' : '',
    ]"
    :style="
      [height ? `height: ${height}` : '', maxHeight ? `max-height: ${maxHeight}` : '']
        .filter(Boolean)
        .join('; ') || undefined
    "
    :aria-label="ariaLabel || undefined"
  >
    <slot />
  </section>
  <aside
    v-else-if="tag === 'aside'"
    class="lu-scrollbar"
    :class="[
      `lu-scrollbar--${axis}`,
      `lu-scrollbar--${size}`,
      always ? 'lu-scrollbar--always' : '',
      overscroll === 'contain' ? 'lu-scrollbar--contain' : '',
    ]"
    :style="
      [height ? `height: ${height}` : '', maxHeight ? `max-height: ${maxHeight}` : '']
        .filter(Boolean)
        .join('; ') || undefined
    "
    :aria-label="ariaLabel || undefined"
  >
    <slot />
  </aside>
  <div
    v-else
    class="lu-scrollbar"
    :class="[
      `lu-scrollbar--${axis}`,
      `lu-scrollbar--${size}`,
      always ? 'lu-scrollbar--always' : '',
      overscroll === 'contain' ? 'lu-scrollbar--contain' : '',
    ]"
    :style="
      [height ? `height: ${height}` : '', maxHeight ? `max-height: ${maxHeight}` : '']
        .filter(Boolean)
        .join('; ') || undefined
    "
    :aria-label="ariaLabel || undefined"
  >
    <slot />
  </div>
</template>

<style scoped>
.lu-scrollbar {
  --_sb-size: var(--ui-scrollbar-size, 6px);
  --_sb-thumb: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.18));
  --_sb-thumb-hover: var(--ui-scrollbar-thumb-hover, rgba(24, 24, 27, 0.34));
  --_sb-track: var(--ui-scrollbar-track, transparent);
  min-width: 0;
  min-height: 0;
  scrollbar-width: auto;
  scrollbar-color: auto;
}

@supports not selector(::-webkit-scrollbar) {
  .lu-scrollbar {
    scrollbar-width: thin;
    scrollbar-color: transparent transparent;
    transition: scrollbar-color var(--ui-animate-time, 0.2s) ease;
  }

  .lu-scrollbar:hover,
  .lu-scrollbar:focus-within,
  .lu-scrollbar--always {
    scrollbar-color: var(--_sb-thumb) var(--_sb-track);
  }
}

.lu-scrollbar--y {
  overflow-y: auto;
  overflow-x: hidden;
}

.lu-scrollbar--x {
  overflow-x: auto;
  overflow-y: hidden;
}

.lu-scrollbar--both {
  overflow: auto;
}

.lu-scrollbar--contain {
  overscroll-behavior: contain;
}

.lu-scrollbar--md {
  --_sb-size: 8px;
}

.lu-scrollbar::-webkit-scrollbar {
  width: var(--_sb-size);
  height: var(--_sb-size);
}

.lu-scrollbar::-webkit-scrollbar-track {
  background: var(--_sb-track);
}

.lu-scrollbar::-webkit-scrollbar-thumb {
  border-radius: var(--ui-scrollbar-radius, 999px);
  background-color: transparent;
  border: 1px solid transparent;
  background-clip: padding-box;
}

.lu-scrollbar:hover::-webkit-scrollbar-thumb,
.lu-scrollbar:focus-within::-webkit-scrollbar-thumb,
.lu-scrollbar--always::-webkit-scrollbar-thumb {
  background-color: var(--_sb-thumb);
}

.lu-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: var(--_sb-thumb-hover);
}

.lu-scrollbar::-webkit-scrollbar-corner {
  background: transparent;
}

.lu-scrollbar::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.lu-scrollbar.lu-scrollbar--x::-webkit-scrollbar {
  height: 10px;
}

.lu-scrollbar.lu-scrollbar--x::-webkit-scrollbar-track {
  margin: 0 8px;
}

.lu-scrollbar.lu-scrollbar--x::-webkit-scrollbar-thumb {
  border: 3px solid transparent;
  background-clip: padding-box;
}
</style>
