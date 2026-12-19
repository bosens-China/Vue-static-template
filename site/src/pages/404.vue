<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
import UiButton from '@/components/ui/UiButton.vue'

const { rootPrefix = './' } = defineProps<{
  rootPrefix?: string
}>()

definePageMeta({
  title: '404 · 页面未找到 · Vue Static Template',
  description: '你访问的页面不存在，可返回站点首页、文档目录或游乐场继续浏览。',
  lang: 'zh-CN',
})

const homeHref = `${rootPrefix}index.html`
const docsHref = `${rootPrefix}docs/introduction.html`
const playgroundHref = `${rootPrefix}playground/index.html`
</script>

<template>
  <main class="max-w-xl mx-auto px-4 sm:px-6 py-20 sm:py-24 text-center space-y-5">
    <p class="text-6xl font-extrabold text-primary m-0">404</p>
    <h1 class="text-2xl font-bold text-foreground m-0">页面未找到</h1>
    <p class="text-muted-foreground text-sm m-0">
      你访问的地址不存在或已变更，可返回首页、查阅文档或前往游乐场。
    </p>
    <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <UiButton :href="homeHref">返回首页</UiButton>
      <UiButton variant="outline" :href="docsHref">浏览文档</UiButton>
      <UiButton variant="secondary" :href="playgroundHref" data-no-prerender>进入游乐场</UiButton>
    </div>
  </main>
</template>
