<script setup lang="ts">
import LuBadge from '@vue-static-template/lulu/LuBadge.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuAvatar from '@vue-static-template/lulu/LuAvatar.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
</script>

<template>
  <LuSpace direction="vertical" size="md">
    <LuSpace size="lg" align="center">
      <LuBadge :count="5">
        <LuButton icon="bell" :icon-only="true" aria-label="系统通知" />
      </LuBadge>
      <LuBadge :count="128" :max="99">
        <LuAvatar name="林清岚" variant="primary" />
      </LuBadge>
      <LuBadge :dot="true" variant="danger">
        <LuButton variant="default" size="sm">更新日志</LuButton>
      </LuBadge>
      <LuBadge text="NEW" variant="primary">
        <LuButton variant="default" size="sm">原生 Popover</LuButton>
      </LuBadge>
    </LuSpace>

    <LuSpace size="sm" align="center">
      <span class="demo-bdg-label">独立徽标：</span>
      <LuBadge :count="12" variant="danger" />
      <LuBadge :count="39" variant="primary" />
      <LuBadge text="0 B JS" variant="success" />
      <LuBadge text="Beta" variant="warning" />
      <LuBadge :count="0" :show-zero="true" variant="default" />
    </LuSpace>
  </LuSpace>
</template>

<style scoped>
.demo-bdg-label {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
</style>
