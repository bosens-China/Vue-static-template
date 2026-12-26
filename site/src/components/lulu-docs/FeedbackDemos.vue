<script setup lang="ts">
import AlertTonesDemo from '@/content/lulu/components/alert/demos/tones.vue'
import EmptyStatesDemo from '@/content/lulu/components/empty/demos/empty-states.vue'
import LightTipComposableDemo from '@/content/lulu/components/light-tip/demos/composable.vue'
import LightTipDeclarativeDemo from '@/content/lulu/components/light-tip/demos/declarative.vue'
import LoadingInlineDemo from '@/content/lulu/components/loading/demos/inline.vue'
import LoadingOverlayDemo from '@/content/lulu/components/loading/demos/overlay.vue'
import ProgressCustomMaxDemo from '@/content/lulu/components/progress/demos/custom-max.vue'
import ProgressSemanticDemo from '@/content/lulu/components/progress/demos/semantic.vue'
import TipsPlacementsDemo from '@/content/lulu/components/tips/demos/tips-placements.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <AlertTonesDemo v-if="slug === 'lu-alert' && demoId === 'tones'" />
    <TipsPlacementsDemo v-else-if="slug === 'lu-tips' && demoId === 'tips-placements'" />
    <LightTipDeclarativeDemo v-else-if="slug === 'lu-light-tip' && demoId === 'declarative'" />
    <LightTipComposableDemo v-else-if="slug === 'lu-light-tip' && demoId === 'composable'" />
    <LoadingInlineDemo v-else-if="slug === 'lu-loading' && demoId === 'inline'" />
    <LoadingOverlayDemo v-else-if="slug === 'lu-loading' && demoId === 'overlay'" />
    <ProgressSemanticDemo v-else-if="slug === 'lu-progress' && demoId === 'semantic'" />
    <ProgressCustomMaxDemo v-else-if="slug === 'lu-progress' && demoId === 'custom-max'" />
    <EmptyStatesDemo v-else-if="slug === 'lu-empty' && demoId === 'empty-states'" />
  </div>
</template>
