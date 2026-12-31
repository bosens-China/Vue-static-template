<script setup lang="ts">
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
</script>

<template>
  <div class="demo-stack demo-narrow">
    <LuInput size="sm" placeholder="紧凑尺寸（适合侧边栏与工具条）" aria-label="紧凑输入" />
    <LuFormItem label="错误状态" error="请输入合法的电子邮箱地址">
      <LuInput name="demoBad" value="invalid@" :invalid="true" />
    </LuFormItem>
    <LuFormItem label="只读 / 禁用" hint="该标识创建后不可修改">
      <LuInput name="demoLocked" value="@vue-static-template/lulu" :disabled="true" />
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
