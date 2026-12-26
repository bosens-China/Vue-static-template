<script setup lang="ts">
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuTextarea from '@vue-static-template/lulu/LuTextarea.vue'
</script>

<template>
  <div class="demo-stack demo-narrow">
    <LuFormItem label="紧凑尺寸 (sm)">
      <LuTextarea size="sm" name="demoSm" :rows="2" placeholder="适合侧边栏与紧凑面板备注..." />
    </LuFormItem>
    <LuFormItem label="大号尺寸 (lg)">
      <LuTextarea size="lg" name="demoLg" :rows="2" placeholder="适合长文摘要或编辑区..." />
    </LuFormItem>
    <LuFormItem label="审核备注" error="退回原因至少需要填写 10 个字符">
      <LuTextarea name="demoReason" :rows="3" :invalid="true" />
    </LuFormItem>
    <LuFormItem label="只读归档记录">
      <LuTextarea name="demoArchive" :rows="2" value="已完成全量静态构建验证。" :disabled="true" />
    </LuFormItem>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.demo-narrow {
  max-width: 520px;
}
</style>
