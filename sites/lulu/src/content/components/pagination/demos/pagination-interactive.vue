<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuPagination from '@vue-static-template/lulu/LuPagination.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

const total = ref(128)
const page = ref(5)

function setTotal(next: number) {
  total.value = next
}
</script>

<template>
  <div class="demo-stack">
    <LuSpace size="sm" align="center">
      <LuButton size="sm" @click="setTotal(128)">128 条数据</LuButton>
      <LuButton size="sm" @click="setTotal(24)">筛选为 24 条</LuButton>
      <LuButton size="sm" @click="setTotal(6)">筛选为 6 条（自动钳制页码）</LuButton>
      <span class="demo-note">当前页码：<strong>{{ page }}</strong></span>
    </LuSpace>
    <LuPagination v-model="page" :total="total" :page-size="10" />
    <LuPagination size="sm" :total="64" :page-size="10" :current-page="2" />
    <LuPagination size="lg" :total="64" :page-size="10" :current-page="2" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.demo-note {
  margin: 0;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
  font-variant-numeric: tabular-nums;
}
.demo-note strong {
  color: var(--ui-blue, #2a80eb);
  font-family: var(--ui-font-mono, monospace);
}
</style>
