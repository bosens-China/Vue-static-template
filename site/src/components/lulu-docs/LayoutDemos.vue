<script setup lang="ts">
import CardBasicDemo from '@/content/lulu/components/card/demos/card-basic.vue'
import CardCoverLinkDemo from '@/content/lulu/components/card/demos/card-cover-link.vue'
import CardHoverableBorderlessDemo from '@/content/lulu/components/card/demos/hoverable-borderless.vue'
import DividerBasicDemo from '@/content/lulu/components/divider/demos/divider-basic.vue'
import GridAutofitDemo from '@/content/lulu/components/grid/demos/grid-autofit.vue'
import GridResponsiveDemo from '@/content/lulu/components/grid/demos/grid-responsive.vue'
import ContainerPaddingDemo from '@/content/lulu/components/layout/demos/container-padding.vue'
import ContainerSizesDemo from '@/content/lulu/components/layout/demos/container-sizes.vue'
import LayoutShellDemo from '@/content/lulu/components/layout/demos/layout-shell.vue'
import ScrollbarBasicDemo from '@/content/lulu/components/scrollbar/demos/scrollbar-basic.vue'
import ScrollbarHorizontalDemo from '@/content/lulu/components/scrollbar/demos/scrollbar-horizontal.vue'
import SpaceConfigCascadeDemo from '@/content/lulu/components/space/demos/space-config-cascade.vue'
import SpaceDirectionsDemo from '@/content/lulu/components/space/demos/space-directions.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <ContainerSizesDemo v-if="slug === 'lu-layout' && demoId === 'container-sizes'" />
    <ContainerPaddingDemo v-else-if="slug === 'lu-layout' && demoId === 'container-padding'" />
    <GridResponsiveDemo v-else-if="slug === 'lu-grid' && demoId === 'grid-responsive'" />
    <GridAutofitDemo v-else-if="slug === 'lu-grid' && demoId === 'grid-autofit'" />
    <CardBasicDemo v-else-if="slug === 'lu-card' && demoId === 'card-basic'" />
    <CardHoverableBorderlessDemo
      v-else-if="slug === 'lu-card' && demoId === 'hoverable-borderless'"
    />
    <CardCoverLinkDemo v-else-if="slug === 'lu-card' && demoId === 'card-cover-link'" />
    <DividerBasicDemo v-else-if="slug === 'lu-divider' && demoId === 'divider-basic'" />
    <ScrollbarBasicDemo v-else-if="slug === 'lu-scrollbar' && demoId === 'scrollbar-basic'" />
    <ScrollbarHorizontalDemo
      v-else-if="slug === 'lu-scrollbar' && demoId === 'scrollbar-horizontal'"
    />
    <LayoutShellDemo v-else-if="slug === 'lu-layout' && demoId === 'layout-shell'" />
    <SpaceDirectionsDemo v-else-if="slug === 'lu-space' && demoId === 'space-directions'" />
    <SpaceConfigCascadeDemo v-else-if="slug === 'lu-space' && demoId === 'space-config-cascade'" />
  </div>
</template>
