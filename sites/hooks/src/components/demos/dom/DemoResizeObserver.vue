<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useResizeObserver } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const boxEl = useTemplateRef<HTMLElement>('boxEl')
const width = ref(280)
const height = ref(108)
const ticks = ref(0)

useResizeObserver(boxEl, (entries) => {
  const entry = entries[0]
  if (!entry) return
  width.value = Math.round(entry.contentRect.width)
  height.value = Math.round(entry.contentRect.height)
  ticks.value += 1
})

function setCompact() {
  if (boxEl.value) boxEl.value.style.width = '200px'
}

function setMedium() {
  if (boxEl.value) boxEl.value.style.width = '340px'
}

function setFull() {
  if (boxEl.value) boxEl.value.style.width = '100%'
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useResizeObserver live demo' : 'useResizeObserver 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useResizeObserver()
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn" @click="setCompact">200px</button>
        <button type="button" class="hk-demo-btn" @click="setMedium">340px</button>
        <button type="button" class="hk-demo-btn" @click="setFull">100%</button>
      </div>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-resize-wrap">
        <div ref="boxEl" class="hk-demo-resize-box">
          <div class="hk-demo-resize-dim">{{ width }} × {{ height }} px</div>
          <span class="hk-demo-stat-label">
            {{
              isEn
                ? `Drag bottom-right corner or tap presets · ${ticks} ticks`
                : `拖拽右下角或点击预设宽度 · 已回调 ${ticks} 次`
            }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
