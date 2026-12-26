<script setup lang="ts">
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
</script>

<template>
  <LuGrid :cols="3" :md-cols="2" :sm-cols="1" gap="md">
    <LuCard title="模块一" padding="sm">桌面 3 列 / 平板 2 列 / 手机 1 列</LuCard>
    <LuCard title="模块二" padding="sm">全程由 CSS 变量驱动断点</LuCard>
    <LuCard title="模块三" padding="sm">minmax(0, 1fr) 防止横向溢出</LuCard>
  </LuGrid>
</template>
