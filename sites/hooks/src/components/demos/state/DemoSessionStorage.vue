<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { useSessionStorage } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const DRAFT_KEY = 'vst-hooks-demo-draft'
const SAMPLE_TEXT = isEn
  ? 'Draft saved only in this browser tab.'
  : '这段草稿仅保存在当前浏览器标签页。'

const draft = useSessionStorage<string>(DRAFT_KEY, '')
const tick = ref(0)

const storedValue = computed(() => {
  void tick.value
  void draft.value
  if (typeof window === 'undefined') return '—'
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY)
    return raw === null ? 'null' : JSON.stringify(raw)
  } catch {
    return 'unavailable'
  }
})

function handleInput(event: Event) {
  const target = event.currentTarget
  if (!(target instanceof HTMLTextAreaElement)) return
  draft.value = target.value
  tick.value += 1
}

function handleFillSample() {
  draft.value = SAMPLE_TEXT
  tick.value += 1
}

function handleClear() {
  draft.value = ''
  tick.value += 1
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useSessionStorage live demo' : 'useSessionStorage 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useSessionStorage()
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn" @click="handleFillSample">
          {{ isEn ? 'Fill sample' : '填入示例' }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleClear">
          {{ isEn ? 'Clear' : '清空' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <textarea
        class="hk-demo-textarea"
        :value="draft"
        :aria-label="isEn ? 'Per-tab draft' : '当前标签页草稿'"
        :placeholder="
          isEn
            ? 'Write a draft — survives reloads, clears when tab closes…'
            : '输入草稿——刷新保留，关闭当前标签页后清空…'
        "
        @input="handleInput"
      ></textarea>
      <div class="hk-demo-codebox">
        <strong>sessionStorage['{{ DRAFT_KEY }}']:</strong> {{ storedValue }}
        <span> · {{ draft.length }} {{ isEn ? 'chars' : '字符' }}</span>
      </div>
    </div>
  </section>
</template>
