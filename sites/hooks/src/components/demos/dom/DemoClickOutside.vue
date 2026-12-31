<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const open = ref(false)
const dismissedCount = ref(0)
const insideCount = ref(0)
const panel = useTemplateRef<HTMLElement>('panel')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function toggle() {
  open.value = !open.value
}

function handleInsideClick() {
  insideCount.value += 1
}

useClickOutside(
  panel,
  () => {
    if (!open.value) return
    open.value = false
    dismissedCount.value += 1
  },
  { ignore: [trigger] },
)
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useClickOutside live demo' : 'useClickOutside 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useClickOutside()
      </span>
      <span class="hk-demo-pill" :class="dismissedCount > 0 ? 'is-on' : undefined">
        {{ isEn ? 'Outside dismissals' : '外部关闭次数' }}: {{ dismissedCount }}
      </span>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-popover-wrap">
        <button ref="trigger" type="button" class="hk-demo-btn is-primary" @click="toggle">
          {{ open ? (isEn ? 'Close popover' : '关闭弹层') : isEn ? 'Open popover' : '打开弹层' }}
        </button>
        <div v-if="open" ref="panel" class="hk-demo-popover">
          <div>
            {{
              isEn
                ? 'Click anywhere outside this box to dismiss it.'
                : '点击此区域外部任意位置即可自动关闭。'
            }}
          </div>
          <div class="hk-demo-row" style="margin-top: 10px">
            <button type="button" class="hk-demo-btn" @click="handleInsideClick">
              {{ isEn ? `Click inside (${insideCount})` : `点击内部不关闭（${insideCount}）` }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
