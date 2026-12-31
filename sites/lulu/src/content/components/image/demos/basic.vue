<script setup lang="ts">
import LuImage from '@vue-static-template/lulu/LuImage.vue'

const cover16x9 =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'><rect width='640' height='360' fill='%232a80eb'/><circle cx='500' cy='100' r='80' fill='%23ffffff' fill-opacity='0.14'/><text x='320' y='190' fill='%23fff' font-family='system-ui,sans-serif' font-size='32' font-weight='700' text-anchor='middle'>16 / 9 Cover</text></svg>"

const coverSquare =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360' viewBox='0 0 360 360'><rect width='360' height='360' fill='%231cad70'/><text x='180' y='190' fill='%23fff' font-family='system-ui,sans-serif' font-size='28' font-weight='700' text-anchor='middle'>1 / 1 Contain</text></svg>"
</script>

<template>
  <div
    style="
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      align-items: start;
    "
  >
    <LuImage
      :src="cover16x9"
      alt="16 比 9 封面图"
      aspect-ratio="16/9"
      caption="默认纯静态 0 B JS（aspect-ratio: 16/9）"
    />
    <LuImage
      :src="coverSquare"
      alt="1 比 1 方形图"
      aspect-ratio="1/1"
      fit="contain"
      radius="12px"
      width="220px"
      caption="圆角 12px + contain"
    />
  </div>
</template>
