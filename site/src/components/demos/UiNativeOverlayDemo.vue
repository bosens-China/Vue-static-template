<script setup lang="ts">
import UiAccordion from '../ui/controls/UiAccordion.vue'
import UiPopover from '../ui/controls/UiPopover.vue'

const faqItems = [
  {
    title: 'UiAccordion 为什么不需要浏览器 JS？',
    content:
      '组件利用 HTML5 原生 details[name] 实现同组互斥折叠，并由编译期 useId() 生成唯一组名，因此输出 0 B JS。',
    open: true,
  },
  {
    title: 'UiPopover 如何关闭浮层？',
    content:
      '借助原生 popover="auto" 与 popovertarget，浏览器顶层渲染层原生接管点击空白处关闭和 ESC 关闭。',
  },
  {
    title: '组件样式会和业务样式冲突吗？',
    content: '组件内部样式通过 <style scoped> 生成确定性作用域属性，按需输出并跨页去重。',
  },
]
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center gap-3">
      <UiPopover triggerLabel="打开零 JS Popover" title="原生 Popover API">
        由浏览器顶层渲染层原生托管，点击空白处或按 ESC 自动收起，无需编写 JavaScript。
      </UiPopover>
      <span class="text-xs text-muted-foreground">
        点击按钮体验原生顶层浮层，按 ESC 或点击外部区域关闭。
      </span>
    </div>

    <UiAccordion :items="faqItems" />
  </div>
</template>
