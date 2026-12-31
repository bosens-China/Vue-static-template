<script setup lang="ts">
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { copyTextToClipboard } from './doc-copy.js'

const { name, importPath } = defineProps<{
  name: string
  importPath: string
}>()

const { locale } = usePage()
const isEn = locale === 'en'
const copyAria = isEn ? `Copy ${name} import statement` : `复制 ${name} 导入语句`
const copyIdleLabel = isEn ? 'Copy' : '复制'
const copyDoneLabel = isEn ? 'Copied' : '已复制'
const copyFailLabel = isEn ? 'Failed' : '复制失败'

const codeEl = useTemplateRef<HTMLElement>('importCode')
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')
let copyTimer: number | undefined

async function handleCopy() {
  const text = codeEl.value?.textContent?.trim() ?? ''
  if (!text) {
    return
  }
  const ok = await copyTextToClipboard(text)
  copyState.value = ok ? 'copied' : 'failed'
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer)
  }
  copyTimer = window.setTimeout(() => {
    copyState.value = 'idle'
    copyTimer = undefined
  }, 1500)
}
</script>

<template>
  <div v-if="importPath" class="import-bar">
    <code ref="importCode" class="import-bar-code">
      <span class="import-kw">{{ 'import ' }}</span>
      <span class="import-id">{{ name }}</span>
      <span class="import-kw">{{ ' from ' }}</span>
      <span class="import-str">'{{ importPath }}'</span>
    </code>
    <button
      type="button"
      class="import-bar-copy"
      :class="
        copyState === 'copied'
          ? 'import-bar-copy--ok'
          : copyState === 'failed'
            ? 'import-bar-copy--err'
            : undefined
      "
      :aria-label="copyAria"
      @click="handleCopy"
    >
      <span v-show="copyState === 'idle'" class="import-bar-btn-inner">
        <LuIcon name="copy" :size="14" />
        <span>{{ copyIdleLabel }}</span>
      </span>
      <span v-show="copyState === 'copied'" class="import-bar-btn-inner">
        <LuIcon name="check" :size="14" />
        <span>{{ copyDoneLabel }}</span>
      </span>
      <span v-show="copyState === 'failed'" class="import-bar-btn-inner">
        <LuIcon name="alert-circle" :size="14" />
        <span>{{ copyFailLabel }}</span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.import-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px 7px 14px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 6px);
  background-color: var(--ui-code-bg, var(--ui-light, #f7f9fa));
  width: 100%;
  max-width: 100%;
  min-width: 0;
}

.import-bar-code {
  flex: 1 1 auto;
  min-width: 0;
  padding: 2px 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  white-space: nowrap;
  font-family: var(--ui-font-mono, monospace);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ui-heading, #1e2433);
}

.import-bar-code::-webkit-scrollbar {
  display: none;
}

.import-kw {
  color: var(--ui-blue, #047857);
}

.import-id {
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.import-str {
  color: var(--ui-green, #059669);
}

.import-bar-copy {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius, 6px);
  background: transparent;
  color: var(--ui-gray, #767f90);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    border-color: var(--ui-border, #d0d0d5);
    background-color: var(--ui-white, #ffffff);
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #047857);
    outline-offset: 1px;
  }
}

.import-bar-copy--ok {
  color: var(--ui-green, #059669);
}

.import-bar-copy--err {
  color: var(--ui-red, #eb4646);
}

.import-bar-btn-inner {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
</style>
