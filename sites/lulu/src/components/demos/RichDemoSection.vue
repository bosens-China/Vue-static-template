<script setup lang="ts">
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import type { ComponentCategory } from '@/data/types.js'
import ContentDemos from './rich/ContentDemos.vue'
import DataDemos from './rich/DataDemos.vue'
import FeedbackDemos from './rich/FeedbackDemos.vue'
import OverlayDemos from './rich/OverlayDemos.vue'

const { category, slug, demoId, anchorId, title, description, code, highlightedHtml } =
  defineProps<{
    category: ComponentCategory
    slug: string
    demoId: string
    anchorId: string
    title: string
    description: string
    code: string
    highlightedHtml: string
  }>()
</script>

<template>
  <LuDemoBlock
    :anchor-id="anchorId"
    :title="title"
    :description="description"
    :code="code"
    :highlighted-html="highlightedHtml"
    lang="vue"
  >
    <ContentDemos
      v-if="category === '内容与文档'"
      :slug="slug"
      :demo-id="demoId"
      :code="code"
      :highlighted-html="highlightedHtml"
    />
    <OverlayDemos v-else-if="category === '浮层'" :slug="slug" :demo-id="demoId" />
    <FeedbackDemos v-else-if="category === '反馈'" :slug="slug" :demo-id="demoId" />
    <DataDemos v-else :slug="slug" :demo-id="demoId" />
  </LuDemoBlock>
</template>
