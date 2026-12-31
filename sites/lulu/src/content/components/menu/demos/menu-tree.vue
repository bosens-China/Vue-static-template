<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'

const treeGroups: readonly LuMenuGroup[] = [
  {
    title: '使用指南',
    open: true,
    items: [
      { label: '快速上手', href: './getting-started.html', active: true },
      { label: '主题定制', href: './theming.html' },
      { label: '图标扩展', href: './icons.html' },
    ],
  },
  {
    title: '基础组件',
    open: false,
    count: 5,
    items: [
      { label: 'LuButton', href: './lu-button.html' },
      { label: 'LuIcon', href: './lu-icon.html' },
      { label: 'LuBadge', href: './lu-badge.html' },
    ],
  },
]
</script>

<template>
  <div class="demo-tree-sider">
    <LuMenu
      mode="vertical"
      variant="tree"
      collapsible
      show-count
      :groups="treeGroups"
      aria-label="可折叠目录树菜单"
    />
  </div>
</template>

<style scoped>
.demo-tree-sider {
  max-width: 260px;
}
</style>
