<script setup lang="ts">
const {
  title = '',
  label = '',
  lang = '',
  content,
  highlightedHtml = '',
  tone = 'default',
} = defineProps<{
  title?: string
  label?: string
  lang?: string
  content: string
  highlightedHtml?: string
  tone?: 'default' | 'subtle'
}>()

const wrapperClass =
  tone === 'subtle'
    ? 'rounded-xl overflow-hidden border border-border bg-muted/20'
    : 'rounded-xl overflow-hidden border border-border bg-muted/30'

const headerClass =
  tone === 'subtle'
    ? 'flex items-center justify-between gap-3 px-4 py-2 border-b border-border bg-muted/40 text-xs text-muted-foreground'
    : 'flex items-center justify-between gap-3 px-4 py-2 border-b border-border text-xs text-muted-foreground'
</script>

<template>
  <div data-code-block :class="wrapperClass">
    <div :class="headerClass">
      <div class="flex items-center gap-2 min-w-0">
        <span v-if="label" class="font-semibold text-foreground/80 shrink-0">{{ label }}</span>
        <span v-if="title" class="font-mono truncate">{{ title }}</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <span v-if="lang" class="uppercase font-mono text-[11px] opacity-80">{{ lang }}</span>
        <button
          type="button"
          data-copy-code
          title="复制代码"
          aria-label="复制代码"
          class="code-copy-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border/80 bg-background/80 text-[11px] font-medium text-muted-foreground cursor-pointer"
        >
          <span class="copy-icon-idle i-lucide-copy text-xs" aria-hidden="true"></span>
          <span class="copy-icon-done i-lucide-check text-xs" aria-hidden="true"></span>
          <span class="copy-label">复制</span>
        </button>
      </div>
    </div>
    <div v-if="highlightedHtml" data-code-source v-html="highlightedHtml"></div>
    <pre
      v-else
      data-code-source
      class="p-4 text-xs sm:text-sm leading-6 overflow-x-auto font-mono text-foreground m-0"
      >{{ content }}</pre>
  </div>
</template>

<style scoped>
.code-copy-btn {
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }

  & .copy-icon-done {
    display: none;
  }

  &.is-copied {
    border-color: hsl(var(--primary) / 0.45);
    background-color: hsl(var(--primary-soft));
    color: hsl(var(--primary));

    & .copy-icon-idle {
      display: none;
    }

    & .copy-icon-done {
      display: inline-block;
    }
  }
}
</style>
