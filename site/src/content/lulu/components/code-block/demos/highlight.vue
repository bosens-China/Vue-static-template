<script setup lang="ts">
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'

const { code = '', highlightedHtml = '' } = defineProps<{
  code?: string
  highlightedHtml?: string
}>()
</script>

<template>
  <LuCodeBlock title="QuickStart.vue" lang="vue" :code="code" :highlighted-html="highlightedHtml" />
</template>
