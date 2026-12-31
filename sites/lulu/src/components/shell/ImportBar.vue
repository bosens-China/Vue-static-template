<script setup lang="ts">
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import { copyTextToClipboard } from '@/utils/doc-copy.js'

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
  if (!text) return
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
  <div v-if="importPath" class="lulu-import-bar">
    <code ref="importCode" class="lulu-import-code">
      <span class="lulu-import-kw">{{ 'import ' }}</span>
      <span class="lulu-import-id">{{ name }}</span>
      <span class="lulu-import-kw">{{ ' from ' }}</span>
      <span class="lulu-import-str">'{{ importPath }}'</span>
    </code>
    <button
      type="button"
      class="lulu-import-copy"
      :class="copyState === 'copied' ? 'is-ok' : copyState === 'failed' ? 'is-err' : undefined"
      :aria-label="copyAria"
      @click="handleCopy"
    >
      <span v-show="copyState === 'idle'" class="lulu-import-btn-inner">
        <LuIcon name="copy" :size="14" />
        <span>{{ copyIdleLabel }}</span>
      </span>
      <span v-show="copyState === 'copied'" class="lulu-import-btn-inner">
        <LuIcon name="check" :size="14" />
        <span>{{ copyDoneLabel }}</span>
      </span>
      <span v-show="copyState === 'failed'" class="lulu-import-btn-inner">
        <LuIcon name="alert-circle" :size="14" />
        <span>{{ copyFailLabel }}</span>
      </span>
    </button>
  </div>
</template>
