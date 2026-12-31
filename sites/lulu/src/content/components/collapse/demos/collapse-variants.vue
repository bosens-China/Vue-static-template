<script setup lang="ts">
import LuCollapse from '@vue-static-template/lulu/LuCollapse.vue'
</script>

<template>
  <div class="demo-stack">
    <LuCollapse
      title="什么是零 VDOM 编译？"
      subtitle="0 B JS · 原生手风琴互斥"
      accordion-group="lulu-faq"
      :open="true"
    >
      组件模板在构建期直接展开为原生 HTML，静态节点不生成任何运行时代码；共享同一 accordion-group
      的折叠项通过原生 details[name] 自动互斥。
    </LuCollapse>
    <LuCollapse title="本地工具模块如何按需拆分？" variant="card" accordion-group="lulu-faq">
      编译器自动把非 use* 本地工具模块输出至 assets/js/utils/*.js，告别手工内联。
    </LuCollapse>
    <LuCollapse title="极简分割风格（适合 FAQ 列表）" variant="ghost" accordion-group="lulu-faq">
      去除外框，仅保留上分割线，适合在文章或文档底部连续排布。
    </LuCollapse>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
