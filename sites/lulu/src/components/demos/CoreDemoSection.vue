<script setup lang="ts">
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import type { ComponentCategory } from '@/data/types.js'
import BasicDemos from './core/BasicDemos.vue'
import FormDemos from './core/FormDemos.vue'
import LayoutDemos from './core/LayoutDemos.vue'
import NavDemos from './core/NavDemos.vue'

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
    <FormDemos v-else :slug="slug" :demo-id="demoId" />
  </LuDemoBlock>
</template>
