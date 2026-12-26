<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import LuScrollbar from '../scrollbar/LuScrollbar.vue'
import { copyText } from '../../../dist/utils/clipboard.js'
import { showLightTip } from '../../../dist/utils/light-tip.js'

const {
  title = '示例演示',
  description = '',
  anchorId = '',
  badge = '',
  code = '',
  highlightedHtml = '',
  lang = '',
  defaultExpanded = false,
  copyable = true,
} = defineProps<{
  title?: string
  description?: string
  anchorId?: string
  badge?: string
  code?: string
  highlightedHtml?: string
  lang?: string
  defaultExpanded?: boolean
  copyable?: boolean
}>()

defineSlots<{
  default?: () => unknown
  actions?: () => unknown
  code?: () => unknown
}>()

const codeBoxEl = useTemplateRef<HTMLDivElement>('demoCodeBox')
const expanded = ref(defaultExpanded)
const copied = ref(false)
let copyTimer: number | undefined

const toggleText = computed(() => (expanded.value ? '收起源码' : '查看源码'))

function toggleCode() {
  expanded.value = !expanded.value
}

function readRenderedDemoCode(): string {
  const box = codeBoxEl.value
  if (!box) return ''
  const candidates = box.querySelectorAll<HTMLElement>('pre code, code')
  let fallback = ''
  for (const el of candidates) {
    const text = (el.textContent ?? '').replace(/\r?\n$/, '')
    if (!fallback && text) fallback = text
    let cur: HTMLElement | null = el
    let hiddenInsideBox = false
    while (cur && cur !== box) {
      if (cur.hidden || cur.style.display === 'none') {
        hiddenInsideBox = true
        break
      }
      cur = cur.parentElement
    }
    if (!hiddenInsideBox && text) return text
  }
  return fallback
}

async function handleCopy() {
  const text = readRenderedDemoCode()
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
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer)
  }
  copyTimer = window.setTimeout(() => {
    copied.value = false
    copyTimer = undefined
  }, 1600)
}
</script>

<template>
  <section class="lu-demo-block">
    <div v-if="title || description || badge" class="lu-demo-head">
      <div class="lu-demo-title-row">
        <h3 :id="anchorId || undefined" class="lu-demo-title">{{ title }}</h3>
        <span v-if="badge" class="lu-demo-badge">{{ badge }}</span>
      </div>
      <p v-if="description" class="lu-demo-desc">{{ description }}</p>
    </div>

    <div class="lu-demo-box">
      <div class="lu-demo-stage">
        <slot />
      </div>

      <div class="lu-demo-bar">
        <div class="lu-demo-bar-left">
          <span v-if="lang" class="lu-demo-lang">{{ lang }}</span>
          <slot name="actions" />
        </div>

        <div class="lu-demo-bar-right">
          <button
            v-show="Boolean(copyable && (code || highlightedHtml))"
            type="button"
            class="lu-demo-btn"
            :class="copied ? 'lu-demo-btn--copied' : undefined"
            :aria-label="`复制${title}代码`"
            @click="handleCopy"
          >
            <span v-show="!copied" class="lu-demo-btn-inner">
              <LuIcon name="copy" :size="14" />
              <span>复制代码</span>
            </span>
            <span v-show="copied" class="lu-demo-btn-inner">
              <LuIcon name="check" :size="14" />
              <span>已复制</span>
            </span>
          </button>

          <button
            type="button"
            class="lu-demo-btn"
            :class="expanded ? 'lu-demo-btn--active' : undefined"
            :aria-expanded="expanded ? 'true' : 'false'"
            :aria-label="`${toggleText}：${title}`"
            @click="toggleCode"
          >
            <LuIcon name="code" :size="14" />
            <span>{{ toggleText }}</span>
          </button>
        </div>
      </div>

      <div ref="demoCodeBox" v-show="expanded" class="lu-demo-code">
        <slot name="code">
          <LuScrollbar axis="x" overscroll="auto" class="lu-demo-code-scroll">
            <div v-if="highlightedHtml" class="lu-demo-code-shiki" v-html="highlightedHtml" />
            <pre v-else class="lu-demo-code-raw"><code>{{ code }}</code></pre>
          </LuScrollbar>
        </slot>
      </div>
    </div>
  </section>
</template>

<style scoped>
.lu-demo-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  max-width: 100%;
}

.lu-demo-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lu-demo-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.lu-demo-title {
  margin: 0;
  font-family: var(--ui-font-display, var(--ui-font-sans, system-ui, sans-serif));
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
  scroll-margin-top: calc(var(--site-header-height, 60px) + 20px);
}

.lu-demo-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background-color: var(--ui-list-selected, #e0f0ff);
  color: var(--ui-blue, #2a80eb);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.lu-demo-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--ui-gray, #767f90);
}

.lu-demo-box {
  border: 1px solid var(--lu-demo-border, var(--ui-border, #d0d0d5));
  border-radius: var(--lu-demo-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: var(--lu-demo-bg, var(--ui-page-bg, #ffffff));
  overflow: hidden;
}

.lu-demo-stage {
  padding: var(--lu-demo-padding, 24px 20px);
}

.lu-demo-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 12px;
  border-top: 1px solid var(--ui-light-border, #ededef);
}

.lu-demo-bar-left,
.lu-demo-bar-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lu-demo-lang {
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 12px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ui-gray, #767f90);
}

.lu-demo-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius, 4px);
  background-color: transparent;
  color: var(--ui-gray, #767f90);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease,
    border-color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    background-color: var(--ui-light, #f7f9fa);
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 1px;
  }
}

.lu-demo-btn-inner {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.lu-demo-btn--active {
  background-color: var(--ui-list-selected, #e0f0ff);
  color: var(--ui-blue, #2a80eb);
}

.lu-demo-btn--copied {
  color: var(--ui-green, #1cad70);
}

.lu-demo-code {
  border-top: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-code-bg, var(--ui-light, #f7f9fa));
}

.lu-demo-code-scroll {
  width: 100%;
}

.lu-demo-code-shiki {
  width: max-content;
  min-width: 100%;
}

.lu-demo-code-shiki :deep(pre.shiki) {
  margin: 0;
  padding: 14px 18px 16px;
  background-color: transparent !important;
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 13px;
  line-height: 1.65;
  overflow: visible;
}

.lu-demo-code-shiki :deep(pre.shiki code),
.lu-demo-code-raw code {
  font-family: inherit;
}

.lu-demo-code-raw {
  margin: 0;
  width: max-content;
  min-width: 100%;
  padding: 14px 18px 16px;
  font-family: var(--ui-font-mono, Consolas, monospace);
  font-size: 13px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
