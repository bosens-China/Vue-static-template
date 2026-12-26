<script setup lang="ts">
import LuImage from '@vue-static-template/lulu/LuImage.vue'

const previewBanner =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='960' height='540' viewBox='0 0 960 540'><defs><linearGradient id='imgGrad' x1='0' y1='0' x2='1' y2='1'><stop stop-color='%233b82f6'/><stop offset='1' stop-color='%2318181b'/></linearGradient></defs><rect width='960' height='540' fill='url(%23imgGrad)'/><text x='480' y='260' fill='%23fff' font-family='system-ui,sans-serif' font-size='44' font-weight='700' text-anchor='middle'>LuImage Top Layer Lightbox</text><text x='480' y='316' fill='%23d4d4d8' font-family='system-ui,sans-serif' font-size='22' text-anchor='middle'>点击查看原图 · Esc 或点击遮罩关闭</text></svg>"
</script>

<template>
  <LuImage
    :src="previewBanner"
    alt="Top Layer 灯箱预览演示图"
    aspect-ratio="16/9"
    width="420px"
    caption="开启 preview 后点击图片弹出原生 <dialog> 灯箱"
    :preview="true"
  />
</template>
