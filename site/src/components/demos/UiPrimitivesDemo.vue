<script setup lang="ts">
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuBadge from '@vue-static-template/lulu/LuBadge.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
</script>

<template>
  <LuSpace direction="vertical" size="lg">
    <LuSpace size="sm">
      <LuButton variant="primary">Primary</LuButton>
      <LuButton variant="default">Default</LuButton>
      <LuButton variant="success">Success</LuButton>
      <LuButton variant="ghost">Ghost</LuButton>
      <LuButton variant="danger">Danger</LuButton>
      <LuTag variant="primary" appearance="subtle">0 B JS</LuTag>
      <LuBadge text="New" variant="primary">
        <LuTag variant="default" appearance="outline">LuLu Static</LuTag>
      </LuBadge>
    </LuSpace>

    <LuCard
      title="零运行时 LuCard"
      subtitle="基于三层 CSS 变量与具名插槽编译的静态卡片容器，不输出浏览器脚本。"
    >
      <p class="demo-card-copy">
        LuCard 支持默认插槽、#cover、#header、#extra 与 #footer，未传入插槽内容时由 CSS
        <code class="doc-inline-code">:empty</code> 自动收起多余间距。
      </p>
      <template #footer>
        <LuSpace size="xs">
          <LuTag variant="primary" size="sm">0 B JS</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">Named Slots</LuTag>
        </LuSpace>
      </template>
    </LuCard>

    <LuGrid :cols="2" gap="sm">
      <LuAlert
        variant="success"
        title="强调提示（success）"
        description="适合说明编译期保证、推荐配置与零运行时约束。"
      />
      <LuAlert
        variant="info"
        title="默认说明（info）"
        description="适合补充背景上下文与兼容性说明，纯静态输出。"
      />
    </LuGrid>
  </LuSpace>
</template>

<style scoped>
.demo-card-copy {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
}
</style>
