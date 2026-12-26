<script setup lang="ts">
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
</script>

<template>
  <LuSpace direction="vertical" size="lg">
    <div>
      <div class="sp-label">水平间距（xs / sm / md / lg）</div>
      <LuSpace direction="vertical" size="sm">
        <LuSpace size="xs">
          <LuTag size="sm">xs (4px)</LuTag>
          <LuButton size="sm">按钮 A</LuButton>
          <LuButton size="sm">按钮 B</LuButton>
        </LuSpace>
        <LuSpace size="md">
          <LuTag size="sm" variant="primary">md (12px)</LuTag>
          <LuButton size="sm" variant="primary">发布</LuButton>
          <LuButton size="sm">保存草稿</LuButton>
          <LuButton size="sm" variant="ghost">预览</LuButton>
        </LuSpace>
        <LuSpace size="xl">
          <LuTag size="sm" variant="success">xl (24px)</LuTag>
          <LuButton size="sm">宽间距左</LuButton>
          <LuButton size="sm">宽间距右</LuButton>
        </LuSpace>
      </LuSpace>
    </div>

    <div>
      <div class="sp-label">两端对齐工具栏（justify="between" + block）</div>
      <LuSpace justify="between" :block="true" class="sp-toolbar">
        <LuSpace size="sm">
          <LuButton size="sm" variant="primary" icon="plus">新建条目</LuButton>
          <LuButton size="sm" icon="download">导出</LuButton>
        </LuSpace>
        <LuButton size="sm" variant="ghost" icon="settings">列设置</LuButton>
      </LuSpace>
    </div>
  </LuSpace>
</template>

<style scoped>
.sp-label {
  margin-bottom: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);
}

.sp-toolbar {
  padding: 10px 12px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
}
</style>
