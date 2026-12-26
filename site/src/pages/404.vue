<script setup lang="ts">
import { definePageMeta, href } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuEmpty from '@vue-static-template/lulu/LuEmpty.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

definePageMeta({
  title: '404 · 页面未找到 · Vue Static Template',
  description: '你访问的页面不存在，可返回站点首页、文档目录或游乐场继续浏览。',
  lang: 'zh-CN',
})

const homeHref = href('/')
const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const playgroundHref = href('/playground/')
</script>

<template>
  <LuContainer size="sm" padding="md" as="main">
    <div class="not-found-wrap">
      <h1 class="not-found-code" aria-label="404 页面未找到">404</h1>
      <LuEmpty
        title="页面未找到"
        description="你访问的地址不存在或已变更，可返回首页、查阅文档或前往游乐场。"
        icon="search"
      >
        <template #action>
          <LuSpace size="sm" justify="center" wrap>
            <LuButton variant="primary" :href="homeHref">返回首页</LuButton>
            <LuButton variant="default" :href="docsHref">浏览文档</LuButton>
            <LuButton variant="default" :href="playgroundHref">进入游乐场</LuButton>
          </LuSpace>
        </template>
      </LuEmpty>
    </div>
  </LuContainer>
</template>

<style scoped>
.not-found-wrap {
  min-height: calc(100vh - 180px);
  padding: 48px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  text-align: center;
}

.not-found-wrap :deep(.lu-empty) {
  width: 100%;
}

.not-found-code {
  margin: 0;
  font-size: 64px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.025em;
  color: var(--ui-blue);
}
</style>
