<script setup lang="ts">
import { definePageMeta } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuEmpty from '@vue-static-template/lulu/LuEmpty.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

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
  <LuContainer size="sm" padding="md" as="main">
    <div class="not-found-wrap">
      <p class="not-found-code">404</p>
      <LuEmpty
        title="页面未找到"
        description="你访问的地址不存在或已变更，可返回首页、查阅文档或前往游乐场。"
        icon="search"
      >
        <template #action>
          <LuSpace size="sm" justify="center">
            <LuButton variant="primary" :href="homeHref">返回首页</LuButton>
            <LuButton variant="default" :href="docsHref">浏览文档</LuButton>
            <LuButton variant="ghost" :href="playgroundHref">进入游乐场</LuButton>
          </LuSpace>
        </template>
      </LuEmpty>
    </div>
  </LuContainer>
</template>

<style scoped>
.not-found-wrap {
  padding: 72px 0 88px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}

.not-found-code {
  margin: 0;
  font-size: 64px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.04em;
  color: var(--ui-blue);
}
</style>
