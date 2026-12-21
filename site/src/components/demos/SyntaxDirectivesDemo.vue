<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vite-plugin-vue-static'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

const inputId = useId()
const draftInput = useTemplateRef('draftInput')

const draft = ref('')
const items = ref(['编译期展开静态节点', '首屏预渲染动态 v-for'])
const showHint = ref(true)
const showDetail = ref(false)

const summary = computed(() => `当前共 ${items.value.length} 条记录`)

function addItem() {
  const text = draft.value.trim()
  if (!text) return
  items.value = [...items.value, text]
  draft.value = ''
}

function focusInput() {
  draftInput.value?.focus()
}

function toggleHint() {
  showHint.value = !showHint.value
}

function toggleDetail() {
  showDetail.value = !showDetail.value
}
</script>

<template>
  <div class="syntax-demo">
    <div class="syntax-row">
      <label :for="inputId" class="syntax-label">新增条目：</label>
      <input
        :id="inputId"
        ref="draftInput"
        v-model="draft"
        type="text"
        placeholder="输入内容后添加"
        class="syntax-input"
      />
      <LuSpace size="sm">
        <LuButton size="sm" variant="primary" @click="addItem">添加</LuButton>
        <LuButton size="sm" @click="focusInput">聚焦输入框</LuButton>
      </LuSpace>
    </div>

    <p class="syntax-summary">{{ summary }}</p>

    <ul class="syntax-list">
      <li v-for="item in items">{{ item }}</li>
    </ul>

    <div class="syntax-toggles">
      <LuButton size="sm" @click="toggleHint">切换 v-show 提示</LuButton>
      <LuButton size="sm" @click="toggleDetail">切换动态 v-if 面板</LuButton>
    </div>

    <div v-show="showHint">
      <LuAlert variant="info" description="v-show 通过 element.style.display 切换显示与隐藏。" />
    </div>

    <div v-if="showDetail" class="syntax-panel syntax-panel--open">
      动态 v-if 分支已挂载：点击后按需切换 DOM 节点。
    </div>
    <div v-else class="syntax-panel">
      动态 v-if 当前处于折叠状态（该初始分支在编译期直接写入 HTML）。
    </div>
  </div>
</template>

<style scoped>
.syntax-demo {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.syntax-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.syntax-label {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ui-heading, #1e2433);
}

.syntax-input {
  flex: 1 1 180px;
  max-width: 280px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--ui-radius, 6px);
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-page-bg, #ffffff);
  color: var(--ui-heading, #1e2433);
  font: inherit;
  font-size: 13.5px;

  &:focus {
    outline: none;
    border-color: var(--ui-blue);
    box-shadow: 0 0 0 3px var(--ui-focus-ring);
  }
}

.syntax-summary {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-blue);
}

.syntax-list {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13.5px;
  color: var(--ui-dark, #4c5161);
}

.syntax-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--ui-light-border, #ededef);
}

.syntax-panel {
  padding: 10px 12px;
  border-radius: var(--ui-radius, 6px);
  border: 1px solid var(--ui-border, #d0d0d5);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}

.syntax-panel--open {
  border-color: var(--vst-soft-border);
  background-color: var(--vst-soft-bg);
  color: var(--ui-heading, #1e2433);
}
</style>
