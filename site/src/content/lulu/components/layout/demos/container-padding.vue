<script setup lang="ts">
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
</script>

<template>
  <LuContainer as="section" size="md" padding="lg" class="demo-shell">
    <p class="demo-copy">
      使用 <code>as="section"</code> 与 <code>padding="lg"</code>，在桌面端保持 32px
      两侧留白，视口小于 640px 时自动收敛至 16px。
    </p>
  </LuContainer>
</template>

<style scoped>
.demo-shell {
  border: 1px solid var(--ui-light-border, #ededef);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
}

.demo-copy {
  margin: 0;
  padding-block: 14px;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
