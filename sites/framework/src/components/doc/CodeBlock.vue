<script setup lang="ts">
const {
  lang = 'text',
  title = '',
  content = '',
  highlightedHtml = '',
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
} = defineProps<{
  lang?: string
  title?: string
  content?: string
  highlightedHtml?: string
  copyLabel?: string
  copiedLabel?: string
}>()

const FILE_PATH_PATTERN =
  /^(?:[@A-Za-z0-9_.[\]-]+\/)*(?:\.[A-Za-z0-9_.-]+|[A-Za-z0-9_.[\]-]+\.[A-Za-z0-9._-]+|[A-Za-z0-9_.-]+\/)$/

const trimmedTitle = title.trim()
const isFilePathTitle = trimmedTitle.length > 0 && FILE_PATH_PATTERN.test(trimmedTitle)
const headerLabel = isFilePathTitle ? trimmedTitle : lang

const copyTimers = new WeakMap<HTMLElement, number>()

async function handleCopyCode(event: Event) {
  const btn = event.currentTarget
  if (!(btn instanceof HTMLElement)) return
  const text = btn.closest('.fw-code')?.querySelector('code')?.textContent ?? ''
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  btn.dataset.copied = 'true'
  const prevTimer = copyTimers.get(btn)
  if (prevTimer !== undefined) window.clearTimeout(prevTimer)
  const timer = window.setTimeout(() => {
    delete btn.dataset.copied
    copyTimers.delete(btn)
  }, 1600)
  copyTimers.set(btn, timer)
}
</script>

<template>
  <div class="fw-code">
    <div class="fw-code-bar">
      <span class="fw-code-title">{{ headerLabel }}</span>
      <div class="fw-code-actions">
        <span v-if="isFilePathTitle" class="fw-code-lang">{{ lang }}</span>
        <button type="button" class="fw-copy-btn" :aria-label="copyLabel" @click="handleCopyCode">
          <span class="fw-copy-idle">
            <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </span>
          <span class="fw-copy-ok" :aria-label="copiedLabel">
            <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
        </button>
      </div>
    </div>
    <div v-if="highlightedHtml" class="fw-code-body" v-html="highlightedHtml"></div>
    <div v-else class="fw-code-body">
      <pre><code>{{ content }}</code></pre>
    </div>
  </div>
</template>
