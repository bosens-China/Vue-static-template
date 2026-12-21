<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import LuCommand from '@vue-static-template/lulu/LuCommand.vue'
import type { LuCommandItem } from '@vue-static-template/lulu/types'

const page = usePage()
const rootPrefix = page.rootPrefix

const indexUrl = `${rootPrefix}assets/command-index.json`

function handleSelect(item: LuCommandItem) {
  if (!item.id || typeof window === 'undefined') return
  window.location.href = `${rootPrefix}${item.id}`
}
</script>

<template>
  <LuCommand
    :indexUrl="indexUrl"
    triggerLabel="搜索文档..."
    placeholder="搜索指南、语法、ESLint、API..."
    emptyText="未找到匹配内容，试试换个关键词"
    @select="handleSelect"
  />
</template>
