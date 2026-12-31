<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { useLocalStorage } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const NOTE_KEY = 'vst-hooks-demo-note'
const TAGS_KEY = 'vst-hooks-demo-tags'
const DEFAULT_NOTE = isEn ? 'Persisted across reloads' : '刷新页面后依然保留'
const DEFAULT_TAGS = ['static', 'zero-vdom']
const PRESET_TAGS = ['static', 'zero-vdom', 'reactivity', 'ssr-safe']

const note = useLocalStorage<string>(NOTE_KEY, DEFAULT_NOTE)
const tags = useLocalStorage<string[]>(TAGS_KEY, [...DEFAULT_TAGS])
const version = ref(0)

function readRaw(key: string): string {
  if (typeof window === 'undefined') return '—'
  try {
    return window.localStorage.getItem(key) ?? 'null'
  } catch {
    return 'unavailable'
  }
}

const rawNote = computed(() => {
  void version.value
  void note.value
  return readRaw(NOTE_KEY)
})

const rawTags = computed(() => {
  void version.value
  void tags.value.length
  return readRaw(TAGS_KEY)
})

function handleNoteInput(event: Event) {
  const target = event.currentTarget
  if (!(target instanceof HTMLInputElement)) return
  note.value = target.value
  version.value += 1
}

function toggleTag(tag: string) {
  const list = tags.value
  if (list.includes(tag)) {
    tags.value = list.filter((item) => item !== tag)
  } else {
    tags.value = [...list, tag]
  }
  version.value += 1
}

function handleReset() {
  note.value = DEFAULT_NOTE
  tags.value = [...DEFAULT_TAGS]
  version.value += 1
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useLocalStorage live demo' : 'useLocalStorage 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useLocalStorage()
      </span>
      <div class="hk-demo-row">
        <span class="hk-demo-pill is-on">{{ isEn ? 'Reload-safe' : '刷新保留' }}</span>
        <button type="button" class="hk-demo-btn" @click="handleReset">
          {{ isEn ? 'Reset' : '重置' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <input
        type="text"
        class="hk-demo-input"
        :value="note"
        :aria-label="isEn ? 'Persistent note' : '持久化备忘'"
        :placeholder="isEn ? 'Edit note and reload the page…' : '编辑内容，刷新页面依然保留…'"
        @input="handleNoteInput"
      />
      <div class="hk-demo-row">
        <button
          v-for="tag in PRESET_TAGS"
          :key="tag"
          type="button"
          class="hk-demo-tag"
          :class="tags.includes(tag) ? 'is-on' : undefined"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
      </div>
      <div class="hk-demo-codebox">
        <div><strong>{{ NOTE_KEY }}:</strong> {{ rawNote }}</div>
        <div><strong>{{ TAGS_KEY }}:</strong> {{ rawTags }}</div>
      </div>
    </div>
  </section>
</template>
