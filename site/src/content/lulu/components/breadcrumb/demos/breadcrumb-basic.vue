<script setup lang="ts">
import LuBreadcrumb from '@vue-static-template/lulu/LuBreadcrumb.vue'

const mainTrail = [
  { label: '概览', href: '../index.html' },
  { label: '组件总览', href: './index.html' },
  { label: 'LuBreadcrumb' },
]

const customTrail = [
  { label: '工作区', href: '../index.html' },
  { label: '设计系统', href: './index.html' },
  { label: '暗色主题令牌' },
]
</script>

<template>
  <div class="demo-stack">
    <LuBreadcrumb :items="mainTrail" />
    <LuBreadcrumb separator="›" :items="customTrail" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
