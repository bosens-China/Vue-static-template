<script setup lang="ts">
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import type { ComponentCategory } from '@/data/lulu/types.js'
import BasicDemos from './BasicDemos.vue'
import ContentDemos from './ContentDemos.vue'
import DataDemos from './DataDemos.vue'
import FeedbackDemos from './FeedbackDemos.vue'
import FormDemos from './FormDemos.vue'
import LayoutDemos from './LayoutDemos.vue'
import NavDemos from './NavDemos.vue'
import OverlayDemos from './OverlayDemos.vue'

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
    <BasicDemos v-if="category === '基础'" :slug="slug" :demo-id="demoId" />
    <LayoutDemos v-else-if="category === '布局'" :slug="slug" :demo-id="demoId" />
    <NavDemos v-else-if="category === '导航'" :slug="slug" :demo-id="demoId" />
    <FormDemos v-else-if="category === '表单'" :slug="slug" :demo-id="demoId" />
    <ContentDemos
      v-else-if="category === '内容与文档'"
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
