<script setup lang="ts">
import LuPager from '@vue-static-template/lulu/LuPager.vue'
</script>

<template>
  <LuPager
    :prev="null"
    :next="{ title: '按需打包策略', href: '../framework/docs/quick-start.html', label: '继续阅读' }"
  />
</template>
