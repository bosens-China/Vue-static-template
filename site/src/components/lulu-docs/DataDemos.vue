<script setup lang="ts">
import CarouselBasicDemo from '@/content/lulu/components/carousel/demos/carousel-basic.vue'
import CarouselMultiDemo from '@/content/lulu/components/carousel/demos/carousel-multi.vue'
import MarqueeBasicDemo from '@/content/lulu/components/marquee/demos/marquee-basic.vue'
import MarqueeCustomDemo from '@/content/lulu/components/marquee/demos/marquee-custom.vue'
import StatisticBasicDemo from '@/content/lulu/components/statistic/demos/statistic-basic.vue'
import StatisticPlainDemo from '@/content/lulu/components/statistic/demos/statistic-plain.vue'
import StatisticVariantsDemo from '@/content/lulu/components/statistic/demos/statistic-variants.vue'
import TableFusedPaginationDemo from '@/content/lulu/components/table/demos/fused-pagination.vue'
import TableLoadingEmptyDemo from '@/content/lulu/components/table/demos/loading-empty.vue'

const { slug, demoId } = defineProps<{
  slug: string
  demoId: string
}>()
</script>

<template>
  <div class="demo-host">
    <TableFusedPaginationDemo v-if="slug === 'lu-table' && demoId === 'fused-pagination'" />
    <TableLoadingEmptyDemo v-else-if="slug === 'lu-table' && demoId === 'loading-empty'" />
    <StatisticBasicDemo v-else-if="slug === 'lu-statistic' && demoId === 'statistic-basic'" />
    <StatisticVariantsDemo v-else-if="slug === 'lu-statistic' && demoId === 'statistic-variants'" />
    <StatisticPlainDemo v-else-if="slug === 'lu-statistic' && demoId === 'statistic-plain'" />
    <CarouselBasicDemo v-else-if="slug === 'lu-carousel' && demoId === 'carousel-basic'" />
    <CarouselMultiDemo v-else-if="slug === 'lu-carousel' && demoId === 'carousel-multi'" />
    <MarqueeBasicDemo v-else-if="slug === 'lu-marquee' && demoId === 'marquee-basic'" />
    <MarqueeCustomDemo v-else-if="slug === 'lu-marquee' && demoId === 'marquee-custom'" />
  </div>
</template>
