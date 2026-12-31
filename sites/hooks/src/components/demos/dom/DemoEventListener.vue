<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useEventListener } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const active = ref(true)
const padEl = useTemplateRef<HTMLElement>('padEl')
const lastKey = ref('—')
const pointerX = ref(0)
const pointerY = ref(0)
const eventCount = ref(0)

useEventListener(
  () => (active.value ? padEl.value : null),
  'pointermove',
  (event) => {
    const pad = padEl.value
    if (!pad) return
    const rect = pad.getBoundingClientRect()
    pointerX.value = Math.round(event.clientX - rect.left)
    pointerY.value = Math.round(event.clientY - rect.top)
    eventCount.value += 1
  },
)

useEventListener(
  () => (active.value && typeof window !== 'undefined' ? window : null),
  'keydown',
  (event) => {
    lastKey.value = event.key === ' ' ? 'Space' : event.key
    eventCount.value += 1
  },
)

function handleToggle() {
  active.value = !active.value
}

function handleReset() {
  lastKey.value = '—'
  pointerX.value = 0
  pointerY.value = 0
  eventCount.value = 0
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useEventListener live demo' : 'useEventListener 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useEventListener()
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn is-primary" @click="handleToggle">
          {{ active ? (isEn ? 'Pause' : '暂停监听') : isEn ? 'Resume' : '恢复监听' }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleReset">
          {{ isEn ? 'Reset' : '重置' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <div ref="padEl" class="hk-demo-pad" :class="active ? 'is-active' : undefined">
        {{
          active
            ? isEn
              ? 'Move pointer here or press any key on your keyboard'
              : '在此区域移动指针，或按下键盘任意键'
            : isEn
              ? 'Listeners paused (reactive target = null)'
              : '监听已暂停（响应式 target 切换为 null，自动解绑）'
        }}
      </div>
      <div class="hk-demo-stat-grid">
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">{{ isEn ? 'Pointer position' : '指针坐标' }}</span>
          <span class="hk-demo-stat-value is-acc">x: {{ pointerX }} · y: {{ pointerY }}</span>
        </div>
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">
            {{ isEn ? 'Last key' : '最近按键' }} · {{ eventCount }}
            {{ isEn ? 'events' : '次' }}
          </span>
          <span class="hk-demo-stat-value">{{ lastKey }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
