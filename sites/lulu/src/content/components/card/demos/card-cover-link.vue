<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
</script>

<template>
  <LuGrid :cols="2" :sm-cols="1" gap="md">
    <LuCard
      title="零运行时编译架构"
      subtitle="博客封面与整卡跳转示例"
      icon="zap"
      badge="推荐"
      href="#demo-card-cover-link"
      padding="sm"
    >
      <template #cover>
        <div class="demo-cover demo-cover--blue">Cover 16 : 7</div>
      </template>
      <p class="demo-copy">
        传入 href 时外层自动渲染为语义化 &lt;a&gt; 标签，支持悬停高亮与焦点框。
      </p>
    </LuCard>

    <LuCard
      title="双主题令牌体系"
      subtitle="图标与徽标特性卡片"
      icon="palette"
      badge="0 B JS"
      :hoverable="true"
      padding="sm"
    >
      <template #cover>
        <div class="demo-cover demo-cover--slate">Design Tokens</div>
      </template>
      <p class="demo-copy">封面区域紧贴卡片顶部无额外留白，空插槽自动折叠不占位。</p>
    </LuCard>
  </LuGrid>
</template>

<style scoped>
.demo-cover {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 16 / 7;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.demo-cover--blue {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--ui-blue, #2a80eb) 22%, transparent),
    color-mix(in srgb, var(--ui-green, #1cad70) 14%, transparent)
  );
  color: var(--ui-heading, #1e2433);
}

.demo-cover--slate {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--ui-dark, #4c5161) 16%, transparent),
    color-mix(in srgb, var(--ui-blue, #2a80eb) 18%, transparent)
  );
  color: var(--ui-heading, #1e2433);
}

.demo-copy {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--ui-dark, #4c5161);
}
</style>
