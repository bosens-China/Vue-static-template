<script setup lang="ts">
import LuProse from '@vue-static-template/lulu/LuProse.vue'

const sampleSvg =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='640' height='260' viewBox='0 0 640 260'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop stop-color='%232a80eb'/><stop offset='1' stop-color='%231cad70'/></linearGradient></defs><rect width='640' height='260' rx='12' fill='url(%23g)'/><text x='50%25' y='50%25' fill='%23fff' font-family='system-ui,sans-serif' font-size='28' font-weight='700' text-anchor='middle' dominant-baseline='middle'>点击图片放大预览</text></svg>"
</script>

<template>
  <LuProse :copyable="true" :zoomable="true" max-width="640px">
    <p>
      鼠标悬停下方代码块可一键复制；点击下方插图将通过原生
      <code>&lt;dialog&gt;</code> 弹出高清灯箱。
    </p>
    <pre><code>pnpm add @vue-static-template/lulu</code></pre>
    <figure>
      <img :src="sampleSvg" alt="LuProse 灯箱预览示例图" />
      <figcaption>图 1：点击图片触发 Top Layer 原生灯箱，支持 Esc 与遮罩关闭</figcaption>
    </figure>
  </LuProse>
</template>
