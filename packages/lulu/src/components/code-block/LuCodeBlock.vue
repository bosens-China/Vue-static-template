<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import LuScrollbar from '../scrollbar/LuScrollbar.vue'
import { copyText } from '../../../dist/utils/clipboard.js'
import { showLightTip } from '../../../dist/utils/light-tip.js'

const {
  title = '',
  label = '',
  lang = 'vue',
  code = '',
  highlightedHtml = '',
  showHeader = true,
  lineNumbers = false,
  maxHeight = '',
  copyable = true,
} = defineProps<{
  title?: string
  label?: string
  lang?: string
  code?: string
  highlightedHtml?: string
  showHeader?: boolean
  lineNumbers?: boolean
  maxHeight?: string
  copyable?: boolean
}>()

const rootEl = useTemplateRef<HTMLDivElement>('codeRoot')
const copied = ref(false)
let resetTimer: number | undefined

const showLang = Boolean(lang && title && title.trim().toLowerCase() !== lang.trim().toLowerCase())

async function handleCopy() {
  const rawText = rootEl.value?.querySelector('pre code, code')?.textContent ?? ''
  const text = rawText.replace(/\r?\n$/, '')
  if (!text) {
    return
  }
  const ok = await copyText(text)
  if (!ok) {
    showLightTip('复制失败，请手动复制', 'danger')
    return
  }
  copied.value = true
  showLightTip(title ? `已复制「${title}」代码` : '代码已复制到剪贴板', 'success')
  if (resetTimer !== undefined) {
    window.clearTimeout(resetTimer)
  }
  resetTimer = window.setTimeout(() => {
    copied.value = false
    resetTimer = undefined
  }, 1800)
}
</script>

<template>
  <div
    ref="codeRoot"
    class="lu-code-block"
    :class="lineNumbers ? 'lu-code-block--line-numbers' : undefined"
  >
    <div v-if="showHeader" class="lu-code-head">
      <div class="lu-code-meta">
        <span v-if="label" class="lu-code-label">{{ label }}</span>
        <span v-if="title" class="lu-code-title">{{ title }}</span>
        <span v-if="showLang" class="lu-code-dot" aria-hidden="true">·</span>
        <span v-if="showLang" class="lu-code-lang">{{ lang }}</span>
      </div>
      <button
        v-if="copyable && Boolean(code || highlightedHtml)"
        type="button"
        class="lu-code-copy"
        :aria-label="copied ? '已复制代码' : '复制代码'"
        @click="handleCopy"
      >
        <span v-show="!copied" class="lu-code-copy-inner"
          ><LuIcon name="copy" :size="14" /><span>复制代码</span></span
        >
        <span v-show="copied" class="lu-code-copy-inner"
          ><LuIcon name="check" :size="14" /><span>已复制</span></span
        >
      </button>
    </div>

    <LuScrollbar
      :axis="maxHeight ? 'both' : 'x'"
      :max-height="maxHeight"
      overscroll="auto"
      class="lu-code-scroll"
    >
      <div v-if="highlightedHtml" class="lu-code-body" v-html="highlightedHtml" />
      <pre v-else class="lu-code-fallback"><code>{{ code }}</code></pre>
    </LuScrollbar>
  </div>
</template>

<style scoped>
.lu-code-block {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--ui-border, #dcdfe6);
  border-radius: calc(var(--ui-radius, 6px) + 2px);
  background-color: var(--ui-code-bg, var(--ui-light, #f7f9fa));
  overflow: hidden;
}

.lu-code-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--ui-light-border, #ebeef2);
  background-color: var(--ui-white, #ffffff);
}

.lu-code-meta {
  flex: 1 1 auto;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}

.lu-code-label {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 4px;
  background-color: var(--ui-list-selected, #e0f0ff);
  color: var(--ui-blue, #2a80eb);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}

.lu-code-title {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.lu-code-lang {
  flex-shrink: 0;
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.lu-code-copy {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius, 6px);
  background-color: transparent;
  color: var(--ui-gray, #767f90);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    border-color: var(--ui-border, #dcdfe6);
    background-color: var(--ui-light, #f7f9fa);
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 1px;
  }
}

.lu-code-copy-inner {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.lu-code-scroll {
  flex: 1 1 auto;
  width: 100%;
}

.lu-code-body {
  width: max-content;
  min-width: 100%;
}

.lu-code-body :deep(pre.shiki) {
  margin: 0;
  padding: 14px 18px 16px;
  background-color: transparent !important;
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 13px;
  line-height: 1.65;
  overflow: visible;
}

.lu-code-body :deep(pre.shiki code),
.lu-code-fallback code {
  font-family: inherit;
}

.lu-code-fallback {
  margin: 0;
  width: max-content;
  min-width: 100%;
  padding: 14px 18px 16px;
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 13px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}

/* Pure CSS line numbers for Shiki pre > code > .line (0 B JS) */
.lu-code-block--line-numbers :deep(pre.shiki code) {
  counter-reset: lu-code-line;
}

.lu-code-block--line-numbers :deep(pre.shiki .line) {
  counter-increment: lu-code-line;
}

.lu-code-block--line-numbers :deep(pre.shiki .line::before) {
  content: counter(lu-code-line);
  display: inline-block;
  width: 2.2em;
  margin-right: 14px;
  text-align: right;
  color: var(--ui-dark-gray, #a2a9b6);
  user-select: none;
}
</style>
