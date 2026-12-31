<script setup lang="ts">
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <div class="demo-stack">
    <LuAlert variant="info" title="Vue Static Template 特性说明">
      支持本地工具模块自动输出、export interface 零代码及相对 CSS @import。
    </LuAlert>
    <LuAlert variant="success" title="构建校验通过">
      所有组件均已通过 Oxlint、TypeScript 7.1 与 Storybook 11 构建验证。
    </LuAlert>
    <LuAlert variant="warning" title="嵌套动态循环提示">
      动态 v-for 内部再嵌套动态 v-for 时建议使用静态骨架行或静态展开。
    </LuAlert>
    <LuAlert variant="danger" title="配置缺失阻断">
      未检测到有效的导出映射，请检查 package.json 的 exports 字段。
      <template #actions>
        <LuButton size="sm" variant="default" href="./index.html">查看目录</LuButton>
      </template>
    </LuAlert>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
