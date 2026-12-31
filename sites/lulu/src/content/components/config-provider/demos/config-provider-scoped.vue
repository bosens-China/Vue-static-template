<script setup lang="ts">
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import LuSwitch from '@vue-static-template/lulu/LuSwitch.vue'
</script>

<template>
  <div class="cfg-grid">
    <LuConfigProvider theme="light" primary-color="#109966" :radius="8" class="cfg-island">
      <div class="cfg-head">局部浅色 + 翡翠绿 + 8px 圆角</div>
      <div class="cfg-body">
        <LuFormItem label="项目名称">
          <LuInput placeholder="继承局部 ConfigProvider" />
        </LuFormItem>
        <LuSwitch label="启用静态按需编译" :checked="true" />
        <div class="cfg-actions">
          <LuButton variant="primary">继承全局配置</LuButton>
          <LuButton variant="primary" style="--ui-blue: #4f46e5; --ui-radius: 999px">
            单组件覆盖
          </LuButton>
        </div>
      </div>
    </LuConfigProvider>

    <LuConfigProvider theme="dark" primary-color="#3b82f6" :radius="6" class="cfg-island">
      <div class="cfg-head">局部现代纯黑（#09090b）独立预览区</div>
      <div class="cfg-body">
        <LuFormItem label="API Endpoint">
          <LuInput placeholder="https://api.example.com" />
        </LuFormItem>
        <LuSwitch label="暗色局部隔离作用域" :checked="true" />
        <div class="cfg-actions">
          <LuButton variant="primary">发布部署</LuButton>
          <LuButton>次级操作</LuButton>
        </div>
      </div>
    </LuConfigProvider>
  </div>
</template>

<style scoped>
.cfg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.cfg-island {
  padding: 18px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cfg-head {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);
}

.cfg-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cfg-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 2px;
}

@media (max-width: 760px) {
  .cfg-grid {
    grid-template-columns: 1fr;
  }
}
</style>
