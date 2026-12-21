<script setup lang="ts">
import LuCollapse from '@vue-static-template/lulu/LuCollapse.vue'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
</script>

<template>
  <LuSpace direction="vertical" size="lg">
    <LuSpace size="md">
      <LuPopover triggerLabel="打开原生 Popover" title="原生 Popover API">
        由浏览器顶层渲染层原生托管，点击空白处或按 ESC 自动收起，无需编写额外浮层库。
      </LuPopover>
      <span class="demo-hint">点击按钮体验原生顶层浮层，按 ESC 或点击外部区域关闭。</span>
    </LuSpace>

    <LuSpace direction="vertical" size="xs">
      <LuCollapse
        variant="card"
        accordionGroup="vst-faq"
        title="LuCollapse 为什么不需要浏览器 JS？"
        open
      >
        组件利用 HTML5 原生 details[name] 实现同组互斥折叠，因此输出严格为 0 B JS。
      </LuCollapse>
      <LuCollapse variant="card" accordionGroup="vst-faq" title="LuPopover 如何关闭浮层？">
        借助原生 popover="auto"，浏览器顶层渲染层原生接管点击空白处关闭和 ESC 关闭。
      </LuCollapse>
      <LuCollapse variant="card" accordionGroup="vst-faq" title="组件样式会和业务样式冲突吗？">
        组件内部样式通过 &lt;style scoped&gt; 生成确定性作用域属性，按需输出并跨页去重。
      </LuCollapse>
    </LuSpace>
  </LuSpace>
</template>

<style scoped>
.demo-hint {
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}
</style>
