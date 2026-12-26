<script setup lang="ts">
import CodeBlockHighlightDemo from '@/content/lulu/components/code-block/demos/highlight.vue'
import CodeBlockOptionsDemo from '@/content/lulu/components/code-block/demos/options.vue'
import CollapseVariantsDemo from '@/content/lulu/components/collapse/demos/collapse-variants.vue'
import CompareBasicDemo from '@/content/lulu/components/compare/demos/compare-basic.vue'
import CompareSlotsDemo from '@/content/lulu/components/compare/demos/compare-slots.vue'
import DemoBlockBasicDemo from '@/content/lulu/components/demo-block/demos/basic.vue'
import DemoBlockCustomCodeDemo from '@/content/lulu/components/demo-block/demos/custom-code.vue'
import ImageBasicDemo from '@/content/lulu/components/image/demos/basic.vue'
import ImagePreviewDemo from '@/content/lulu/components/image/demos/preview.vue'
import ProseBasicDemo from '@/content/lulu/components/prose/demos/basic.vue'
import ProseInteractiveDemo from '@/content/lulu/components/prose/demos/interactive.vue'
import StepsBasicDemo from '@/content/lulu/components/steps/demos/steps-basic.vue'
import StepsHorizontalDemo from '@/content/lulu/components/steps/demos/steps-horizontal.vue'
import StepsPlainDemo from '@/content/lulu/components/steps/demos/steps-plain.vue'
import TimelineBasicDemo from '@/content/lulu/components/timeline/demos/timeline-basic.vue'
import TimelineCompactDemo from '@/content/lulu/components/timeline/demos/timeline-compact.vue'
import TimelinePlainDemo from '@/content/lulu/components/timeline/demos/timeline-plain.vue'

const {
  slug,
  demoId,
  code = '',
  highlightedHtml = '',
} = defineProps<{
  slug: string
  demoId: string
  code?: string
  highlightedHtml?: string
}>()
</script>

<template>
  <div class="demo-host">
    <CodeBlockHighlightDemo
      v-if="slug === 'lu-code-block' && demoId === 'highlight'"
      :code="code"
      :highlighted-html="highlightedHtml"
    />
    <CodeBlockOptionsDemo
      v-else-if="slug === 'lu-code-block' && demoId === 'options'"
      :code="code"
      :highlighted-html="highlightedHtml"
    />
    <ProseBasicDemo v-else-if="slug === 'lu-prose' && demoId === 'basic'" />
    <ProseInteractiveDemo v-else-if="slug === 'lu-prose' && demoId === 'interactive'" />
    <ImageBasicDemo v-else-if="slug === 'lu-image' && demoId === 'basic'" />
    <ImagePreviewDemo v-else-if="slug === 'lu-image' && demoId === 'preview'" />
    <DemoBlockBasicDemo v-else-if="slug === 'lu-demo-block' && demoId === 'basic'" />
    <DemoBlockCustomCodeDemo v-else-if="slug === 'lu-demo-block' && demoId === 'custom-code'" />
    <StepsBasicDemo v-else-if="slug === 'lu-steps' && demoId === 'steps-basic'" />
    <StepsHorizontalDemo v-else-if="slug === 'lu-steps' && demoId === 'steps-horizontal'" />
    <StepsPlainDemo v-else-if="slug === 'lu-steps' && demoId === 'steps-plain'" />
    <CompareBasicDemo v-else-if="slug === 'lu-compare' && demoId === 'compare-basic'" />
    <CompareSlotsDemo v-else-if="slug === 'lu-compare' && demoId === 'compare-slots'" />
    <TimelineBasicDemo v-else-if="slug === 'lu-timeline' && demoId === 'timeline-basic'" />
    <TimelineCompactDemo v-else-if="slug === 'lu-timeline' && demoId === 'timeline-compact'" />
    <TimelinePlainDemo v-else-if="slug === 'lu-timeline' && demoId === 'timeline-plain'" />
    <CollapseVariantsDemo v-else-if="slug === 'lu-collapse' && demoId === 'collapse-variants'" />
  </div>
</template>
