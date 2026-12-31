<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import type { LuIconName } from '@vue-static-template/lulu/types'

const icons: readonly LuIconName[] = [
  'sun',
  'moon',
  'monitor',
  'palette',
  'menu',
  'x',
  'check',
  'copy',
  'code',
  'chevron-down',
  'chevron-up',
  'chevron-right',
  'chevron-left',
  'arrow-right',
  'arrow-left',
  'arrow-up',
  'search',
  'filter',
  'sliders',
  'settings',
  'info',
  'check-circle',
  'alert-triangle',
  'alert-circle',
  'external-link',
  'github',
  'layers',
  'layout-grid',
  'book-open',
  'file-text',
  'terminal',
  'refresh-cw',
  'plus',
  'trash-2',
  'download',
  'package',
  'zap',
  'eye',
  'panel-right',
  'shield-check',
  'user',
  'bell',
  'list',
  'star',
  'bookmark',
  'rss',
  'calendar',
  'clock',
  'tag',
  'hash',
  'link',
  'folder',
  'share-2',
  'heart',
  'message-square',
  'globe',
  'mail',
  'edit',
]
</script>

<template>
  <div class="icon-grid">
    <div v-for="ic in icons" :key="ic" class="icon-cell">
      <LuIcon :name="ic" :size="20" />
      <span class="icon-cell-name">{{ ic }}</span>
    </div>
  </div>
</template>

<style scoped>
.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
  gap: 10px;
}
.icon-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 8px;
  border: 1px solid var(--ui-light-border, #ededef);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-heading, #1e2433);
}
.icon-cell-name {
  font-family: var(--ui-font-mono);
  font-size: 11px;
  color: var(--ui-gray, #767f90);
}
</style>
