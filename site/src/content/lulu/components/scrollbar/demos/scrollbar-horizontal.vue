<script setup lang="ts">
import LuScrollbar from '@vue-static-template/lulu/LuScrollbar.vue'

const cards = [
  { code: '--ui-page-bg', desc: '页面主画布底色' },
  { code: '--ui-white', desc: '卡片与浮层表面色' },
  { code: '--ui-light', desc: '次级容器与侧边栏底色' },
  { code: '--ui-border', desc: '极细发丝分割线' },
  { code: '--ui-blue', desc: '品牌强调色与交互焦点' },
  { code: '--ui-radius', desc: '全局组件圆角半径' },
  { code: '--ui-scrollbar-size', desc: '滚动条轨道宽度' },
]
</script>

<template>
  <LuScrollbar axis="x" :always="true">
    <div class="sb-strip">
      <div v-for="card in cards" class="sb-chip">
        <code class="sb-code">{{ card.code }}</code>
        <span class="sb-desc">{{ card.desc }}</span>
      </div>
    </div>
  </LuScrollbar>
</template>

<style scoped>
.sb-strip {
  display: inline-flex;
  gap: 12px;
  padding: 4px 2px 12px;
}

.sb-chip {
  flex: 0 0 auto;
  width: 190px;
  padding: 12px 14px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: calc(var(--ui-radius, 4px) + 2px);
  background-color: var(--ui-white, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sb-code {
  font-family: var(--ui-font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-blue, #2a80eb);
}

.sb-desc {
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}
</style>
