<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuSwitch from '@vue-static-template/lulu/LuSwitch.vue'

const preloadEnabled = ref(true)

function togglePreload() {
  preloadEnabled.value = !preloadEnabled.value
}
</script>

<template>
  <div class="demo-stack">
    <LuSwitch size="sm" label="紧凑开关（sm）" :checked="true" :show-status="true" />
    <LuSpace size="md" align="center">
      <LuSwitch v-model="preloadEnabled" label="启用静态资源预加载（md）" :show-status="true" />
      <LuButton size="sm" @click="togglePreload">父级切换状态</LuButton>
      <span class="demo-sw-status"
        >modelValue：<strong>{{ preloadEnabled ? 'true' : 'false' }}</strong></span
      >
    </LuSpace>
    <LuSwitch size="lg" label="大号开关（lg）" :checked="false" :show-status="true" />
    <LuSwitch label="禁用状态（不可切换）" :checked="false" :disabled="true" :show-status="true" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.demo-sw-status {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
.demo-sw-status strong {
  font-family: var(--ui-font-mono, monospace);
  color: var(--ui-blue, #2a80eb);
}
</style>
