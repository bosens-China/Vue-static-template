<script setup lang="ts">
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'

const { code = '', highlightedHtml = '' } = defineProps<{
  code?: string
  highlightedHtml?: string
}>()
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 14px">
    <LuCodeBlock
      label="类型签名"
      title="types.ts"
      lang="ts"
      :code="code"
      :highlighted-html="highlightedHtml"
      :line-numbers="true"
      max-height="220px"
    />
    <LuCodeBlock
      label="只读"
      title="static.html"
      lang="html"
      code='<div class="lu-card">0 B JS 静态输出</div>'
      :copyable="false"
    />
  </div>
</template>
