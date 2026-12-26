<script setup lang="ts">
import LuCompare from '@vue-static-template/lulu/LuCompare.vue'

const left = { title: '静态 CSS 令牌方案', badge: '零 JS', tone: 'positive' as const }
const right = { title: '常规主题方案', badge: '对照', tone: 'neutral' as const }
</script>

<template>
  <LuCompare :left="left" :right="right">
    <template #left>
      <p class="demo-cmp-text">
        直接覆写 <code>--ui-blue</code> 或使用
        <code>&lt;LuConfigProvider&gt;</code> 穿透作用域，无需运行 JavaScript 即可切换整套配色。
      </p>
    </template>
    <template #right>
      <p class="demo-cmp-text">
        适合需要同时兼容第三方 CSS-in-JS 运行时或动态下发远程主题 JSON 的既有业务系统。
      </p>
    </template>
  </LuCompare>
</template>

<style scoped>
.demo-cmp-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ui-dark, #4c5161);
}

.demo-cmp-text code {
  padding: 1px 5px;
  border-radius: 4px;
  background-color: var(--ui-code-bg, #f6f8fa);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 12.5px;
}
</style>
