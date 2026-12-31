<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'

const groups = [
  {
    title: '快速开始',
    items: [
      { label: '简介与安装', href: './getting-started.html', icon: 'book-open' as const },
      {
        label: '按需打包策略',
        href: '../framework/docs/quick-start.html',
        icon: 'zap' as const,
        badge: '0 B',
      },
      { label: '主题与令牌', href: './theming.html', icon: 'palette' as const },
    ],
  },
  {
    title: '更多资源',
    items: [
      { label: '更新日志', href: './index.html', icon: 'file-text' as const, disabled: true },
      {
        label: 'GitHub 仓库',
        href: 'https://github.com/bosens-China/Vue-static-template',
        icon: 'github' as const,
        external: true,
      },
    ],
  },
]
</script>

<template>
  <div class="demo-sider">
    <LuMenu
      mode="vertical"
      :groups="groups"
      active-href="../framework/docs/quick-start.html"
      aria-label="文档侧边菜单"
    />
  </div>
</template>

<style scoped>
.demo-sider {
  max-width: 260px;
}
</style>
