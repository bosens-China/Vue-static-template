<script setup lang="ts">
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuTextarea from '@vue-static-template/lulu/LuTextarea.vue'
</script>

<template>
  <div class="demo-narrow">
    <LuFormItem label="发布变更说明" hint="支持 Markdown 纯文本，建议控制在 240 字以内。">
      <LuTextarea
        name="demoChangelog"
        :rows="4"
        :maxlength="240"
        placeholder="请输入本次组件升级的关键改动与兼容说明..."
      />
    </LuFormItem>
  </div>
</template>

<style scoped>
.demo-narrow {
  max-width: 520px;
}
</style>
