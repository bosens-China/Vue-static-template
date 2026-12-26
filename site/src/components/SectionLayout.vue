<script setup lang="ts">
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuDrawer from '@vue-static-template/lulu/LuDrawer.vue'
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'

const {
  title,
  menuGroups,
  siderPersistKey,
  siderAriaLabel = '侧边导航',
  mobileAriaLabel = '移动端目录',
  siderWidth = '260px',
} = defineProps<{
  title: string
  menuGroups: readonly LuMenuGroup[]
  siderPersistKey: string
  siderAriaLabel?: string
  mobileAriaLabel?: string
  siderWidth?: string
}>()

defineSlots<{
  default?: () => unknown
  'sider-header'?: () => unknown
  'mobile-extra'?: () => unknown
}>()
</script>

<template>
  <LuContainer size="xl" padding="md">
    <div class="section-mobile-bar">
      <LuDrawer
        :title="title"
        placement="left"
        size="sm"
        :triggerLabel="title"
        triggerVariant="default"
        triggerSize="sm"
        triggerIcon="list"
      >
        <LuMenu mode="vertical" :groups="menuGroups" :ariaLabel="mobileAriaLabel" />
      </LuDrawer>
      <div v-if="$slots['mobile-extra']" class="section-mobile-extra">
        <slot name="mobile-extra" />
      </div>
    </div>

    <LuLayout
      class="section-layout"
      :siderWidth="siderWidth"
      headerOffset="64px"
      :stickyHeader="false"
      :bordered="false"
      :hideSiderOnMobile="true"
      :siderPersistKey="siderPersistKey"
      :siderAriaLabel="siderAriaLabel"
    >
      <template v-if="$slots['sider-header']" #sider-header><slot name="sider-header" /></template>

      <template #sider>
        <div class="section-sider-pad">
          <LuMenu mode="vertical" :groups="menuGroups" :ariaLabel="title" />
        </div>
      </template>

      <div class="section-content-slot">
        <slot />
      </div>
    </LuLayout>
  </LuContainer>
</template>

<style scoped>
.section-mobile-bar {
  display: none;
  position: sticky;
  top: var(--site-header-height, 64px);
  z-index: 20;
  padding: 10px 0;
  margin-bottom: 12px;
  gap: 10px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  background-color: color-mix(in srgb, var(--ui-page-bg, #ffffff) 94%, transparent);
  backdrop-filter: blur(8px);
}

.section-mobile-extra {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.section-layout {
  --lu-layout-sider-bg: var(--ui-page-bg, #ffffff);
}

.section-layout :deep(.lu-layout-sider) {
  border-right: 1px solid var(--ui-light-border, #ededef);
}

.section-layout :deep(.lu-layout-sider-header:not(:empty)) {
  padding: 20px 18px 12px 0;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
}

.section-sider-pad {
  padding: 24px 18px 36px 0;
}

.section-content-slot {
  padding: 28px 0 48px 36px;
  min-width: 0;
}

@media (max-width: 1024px) {
  .section-mobile-bar {
    display: flex;
    align-items: center;
  }

  .section-content-slot {
    padding: 8px 0 40px;
  }
}
</style>
