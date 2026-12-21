<script setup lang="ts">
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuDrawer from '@vue-static-template/lulu/LuDrawer.vue'
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'
import LuScrollbar from '@vue-static-template/lulu/LuScrollbar.vue'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import { apiNavGroups as navGroups } from '@/data/api'

const { currentPath = '/api/macros', rootPrefix = '../' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()

const docsHref = `${rootPrefix}docs/introduction.html`
const playgroundHref = `${rootPrefix}playground/index.html`

const menuGroups: readonly LuMenuGroup[] = [
  ...navGroups.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({
      label: item.label,
      href: `./${item.slug}.html`,
      active: currentPath === `/api/${item.slug}`,
      prerender: 'eager' as const,
    })),
  })),
  {
    title: '相关入口',
    items: [
      { label: '指南文档', href: docsHref, icon: 'book-open', prerender: 'eager' },
      { label: '在线游乐场', href: playgroundHref, icon: 'terminal' },
    ],
  },
]
</script>

<template>
  <LuContainer size="xl" padding="md">
    <div class="api-mobile-bar">
      <LuDrawer
        title="API 目录"
        placement="left"
        size="sm"
        triggerLabel="API 目录"
        triggerVariant="default"
        triggerSize="sm"
        triggerIcon="list"
      >
        <LuMenu mode="vertical" :groups="menuGroups" ariaLabel="移动端 API 目录" />
      </LuDrawer>
    </div>

    <LuLayout
      siderWidth="260px"
      headerOffset="64px"
      :stickyHeader="false"
      :bordered="false"
      :hideSiderOnMobile="true"
      siderAriaLabel="API 侧边导航"
    >
      <template #sider>
        <div class="site-sidebar-anchor api-sider-inner">
          <LuScrollbar axis="y" overscroll="contain" class="api-sider-scroll">
            <div class="api-sider-pad">
              <LuMenu mode="vertical" :groups="menuGroups" ariaLabel="API 目录" />
            </div>
          </LuScrollbar>
        </div>
      </template>

      <div class="api-content-slot">
        <slot />
      </div>
    </LuLayout>
  </LuContainer>
</template>

<style scoped>
.api-mobile-bar {
  display: none;
  position: sticky;
  top: var(--site-header-height, 64px);
  z-index: 20;
  padding: 10px 0;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
  background-color: color-mix(in srgb, var(--ui-page-bg, #ffffff) 94%, transparent);
  backdrop-filter: blur(8px);
}

.api-sider-inner {
  height: 100%;
  border-right: 1px solid var(--ui-light-border, #ededef);
  background-color: var(--ui-page-bg, #ffffff);
}

.api-sider-scroll {
  height: 100%;
}

.api-sider-pad {
  padding: 24px 18px 36px 0;
}

.api-content-slot {
  padding: 28px 0 48px 36px;
  min-width: 0;
}

@media (max-width: 960px) {
  .api-mobile-bar {
    display: flex;
    align-items: center;
  }

  .api-content-slot {
    padding: 8px 0 40px;
  }
}
</style>
