<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useElementEffect } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const mounted = ref(true)
const targetEl = useTemplateRef<HTMLElement>('targetEl')
const logs = ref<string[]>([])

function stamp(): string {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function pushLog(message: string) {
  logs.value = [`${stamp()}  ${message}`, ...logs.value].slice(0, 8)
}

useElementEffect(targetEl, (el) => {
  el.dataset.effectActive = 'true'
  pushLog(isEn ? 'setup(el) -> data-effect-active="true"' : 'setup(el) -> 已绑定元素属性')
  return () => {
    delete el.dataset.effectActive
    pushLog(isEn ? 'cleanup() -> removed attribute' : 'cleanup() -> 已自动执行清理')
  }
})

function handleToggle() {
  mounted.value = !mounted.value
}

function handleClear() {
  logs.value = []
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useElementEffect live demo' : 'useElementEffect 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useElementEffect()
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn is-primary" @click="handleToggle">
          {{
            mounted
              ? isEn
                ? 'Unmount target'
                : '卸载目标元素'
              : isEn
                ? 'Mount target'
                : '重新挂载元素'
          }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleClear">
          {{ isEn ? 'Clear log' : '清空日志' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <div v-if="mounted" ref="targetEl" class="hk-demo-target-box">
        {{
          isEn
            ? 'Target element is mounted — setup(el) highlighted this border automatically.'
            : '目标元素已挂载——setup(el) 已自动激活高亮状态。'
        }}
      </div>
      <div v-else class="hk-demo-target-box">
        {{
          isEn
            ? 'Target element is unmounted — cleanup() ran automatically.'
            : '目标元素已卸载——cleanup() 清理回调已自动触发。'
        }}
      </div>
      <ul class="hk-demo-log" :aria-label="isEn ? 'Lifecycle log' : '生命周期日志'">
        <li v-if="logs.length === 0">
          {{ isEn ? 'Toggle mount state to inspect logs…' : '切换挂载状态以观察日志…' }}
        </li>
        <li v-for="(entry, idx) in logs" :key="idx">{{ entry }}</li>
      </ul>
    </div>
  </section>
</template>
