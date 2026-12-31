<script setup lang="ts">
import BackTopBasicDemo from '@/content/components/back-top/demos/back-top-basic.vue'
import BreadcrumbBasicDemo from '@/content/components/breadcrumb/demos/breadcrumb-basic.vue'
import CommandPaletteDemo from '@/content/components/command/demos/palette.vue'
import MenuHorizontalDemo from '@/content/components/menu/demos/menu-horizontal.vue'
import MenuTreeDemo from '@/content/components/menu/demos/menu-tree.vue'
import MenuVerticalDemo from '@/content/components/menu/demos/menu-vertical.vue'
import PagerBasicDemo from '@/content/components/pager/demos/pager-basic.vue'
import PagerEdgeDemo from '@/content/components/pager/demos/pager-edge.vue'
import PaginationInteractiveDemo from '@/content/components/pagination/demos/pagination-interactive.vue'
import TabCardPillDemo from '@/content/components/tab/demos/card-pill.vue'
import TabLineDisabledDemo from '@/content/components/tab/demos/line-disabled.vue'
import TocBasicDemo from '@/content/components/toc/demos/toc-basic.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <BreadcrumbBasicDemo v-if="slug === 'lu-breadcrumb' && demoId === 'breadcrumb-basic'" />
    <MenuVerticalDemo v-else-if="slug === 'lu-menu' && demoId === 'menu-vertical'" />
    <MenuTreeDemo v-else-if="slug === 'lu-menu' && demoId === 'menu-tree'" />
    <MenuHorizontalDemo v-else-if="slug === 'lu-menu' && demoId === 'menu-horizontal'" />
    <TabLineDisabledDemo v-else-if="slug === 'lu-tab' && demoId === 'line-disabled'" />
    <TabCardPillDemo v-else-if="slug === 'lu-tab' && demoId === 'card-pill'" />
    <PaginationInteractiveDemo
      v-else-if="slug === 'lu-pagination' && demoId === 'pagination-interactive'"
    />
    <CommandPaletteDemo v-else-if="slug === 'lu-command' && demoId === 'palette'" />
    <TocBasicDemo v-else-if="slug === 'lu-toc' && demoId === 'toc-basic'" />
    <PagerBasicDemo v-else-if="slug === 'lu-pager' && demoId === 'pager-basic'" />
    <PagerEdgeDemo v-else-if="slug === 'lu-pager' && demoId === 'pager-edge'" />
    <BackTopBasicDemo v-else-if="slug === 'lu-back-top' && demoId === 'back-top-basic'" />
  </div>
</template>
