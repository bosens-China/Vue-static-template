<script setup lang="ts">
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'

const previewCode = `<div class="hero">Hello LuLu Static</div>`
</script>

<template>
  <LuDemoBlock
    title="自定义工具栏与源码区"
    description="通过 #actions 扩展工具栏，通过 #code 挂载多标签或增强代码块。"
    badge="Slot"
    :default-expanded="true"
    :copyable="false"
  >
    <div style="display: flex; align-items: center; gap: 8px">
      <LuTag variant="primary">SSR 预渲染</LuTag>
      <LuTag variant="success">零 VDOM</LuTag>
    </div>

    <template #actions>
      <span style="font-size: 12px; color: var(--ui-gray, #767f90)">编译产物对比</span>
    </template>

    <template #code>
      <div style="padding: 12px">
        <LuCodeBlock
          label="输出"
          title="index.html"
          lang="html"
          :code="previewCode"
          :line-numbers="true"
        />
      </div>
    </template>
  </LuDemoBlock>
</template>
