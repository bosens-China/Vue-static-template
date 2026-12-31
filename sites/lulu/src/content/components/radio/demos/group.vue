<script setup lang="ts">
import LuRadio from '@vue-static-template/lulu/LuRadio.vue'
import LuDivider from '@vue-static-template/lulu/LuDivider.vue'

const hashOptions = [
  { value: 'external', label: 'external（默认，业务文件保持语义名）' },
  { value: 'all', label: 'all（全量内容哈希）' },
  { value: 'none', label: 'none（禁用哈希）' },
  { value: 'legacy', label: '旧版兼容模式（禁用）', disabled: true },
]
</script>

<template>
  <div class="demo-stack">
    <LuRadio name="hashMode" :options="hashOptions" default-value="external" direction="vertical" />
    <LuDivider label="水平快捷组" align="left" spacing="sm" />
    <LuRadio
      name="envMode"
      :options="[
        { value: 'dev', label: '开发环境' },
        { value: 'staging', label: '预发环境' },
        { value: 'prod', label: '生产环境' },
      ]"
      default-value="prod"
    />
    <LuDivider label="三档尺寸（sm / md / lg）" align="left" spacing="sm" />
    <div class="demo-row">
      <LuRadio name="radioSize" size="sm" value="sm" label="紧凑 (sm)" />
      <LuRadio name="radioSize" size="md" value="md" label="默认 (md)" :checked="true" />
      <LuRadio name="radioSize" size="lg" value="lg" label="大号 (lg)" />
    </div>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
</style>
