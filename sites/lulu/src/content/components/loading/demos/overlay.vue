<script setup lang="ts">
import LuLoading from '@vue-static-template/lulu/LuLoading.vue'
</script>

<template>
  <LuLoading :overlay="true" label="正在重新生成产物清单...">
    <div class="overlay-sample-box">
      <p class="overlay-sample-title">被覆盖的业务内容区域</p>
      <p class="overlay-sample-desc">加载期间保持布局几何稳定，避免页面跳动。</p>
    </div>
  </LuLoading>
</template>

<style scoped>
.overlay-sample-box {
  padding: 24px 18px;
  border: 1px solid var(--ui-light-border, #ededef);
  border-radius: var(--ui-radius, 4px);
}
.overlay-sample-title {
  margin: 0 0 6px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}
.overlay-sample-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--ui-gray, #767f90);
}
</style>
