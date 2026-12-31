<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vite-plugin-vue-static'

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
  <div class="sx-demo">
    <div class="sx-row">
      <label :for="inputId" class="sx-label">新增条目：</label>
      <input
        :id="inputId"
        ref="draftInput"
        v-model="draft"
        type="text"
        placeholder="输入内容后添加"
        class="sx-input"
      />
      <div class="sx-btns">
        <button type="button" class="sx-btn is-primary" @click="addItem">添加</button>
        <button type="button" class="sx-btn" @click="focusInput">聚焦输入框</button>
      </div>
    </div>

    <p class="sx-summary">{{ summary }}</p>

    <ul class="sx-list">
      <li v-for="item in items">{{ item }}</li>
    </ul>

    <div class="sx-toggles">
      <button type="button" class="sx-btn" @click="toggleHint">切换 v-show 提示</button>
      <button type="button" class="sx-btn" @click="toggleDetail">切换动态 v-if 面板</button>
    </div>

    <div v-show="showHint" class="sx-tip">
      v-show 通过 <code>element.style.display</code> 切换显示与隐藏。
    </div>

    <div v-if="showDetail" class="sx-panel is-open">
      动态 v-if 分支已挂载：点击后按需切换 DOM 节点。
    </div>
    <div v-else class="sx-panel">
      动态 v-if 当前处于折叠状态（该初始分支在编译期直接写入 HTML）。
    </div>
  </div>
</template>

<style scoped>
.sx-demo {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sx-row,
.sx-btns,
.sx-toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sx-label {
  font-size: 0.84375rem;
  font-weight: 500;
  color: var(--ink);
}

.sx-input {
  flex: 1 1 180px;
  max-width: 280px;
  height: 32px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--rule2);
  background: var(--surface-elevated, var(--bg));
  color: var(--ink);
  font: inherit;
  font-size: 0.84375rem;

  &:focus {
    outline: 2px solid var(--acc);
    outline-offset: 1px;
    border-color: var(--acc);
  }
}

.sx-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--rule2);
  background: var(--surface-elevated, var(--bg));
  color: var(--ink);
  font: 500 0.8125rem / 1 var(--sans);
  cursor: pointer;

  &:hover {
    border-color: var(--ink3);
    background: var(--wash-hover, var(--surface));
  }

  &.is-primary {
    border-color: var(--acc);
    background: var(--acc);
    color: var(--acc-ink);
  }
}

.sx-summary {
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--acc);
  font-variant-numeric: tabular-nums;
}

.sx-list {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.84375rem;
  color: var(--ink2);
}

.sx-toggles {
  padding-top: 12px;
  border-top: 1px solid var(--rule);
}

.sx-tip {
  padding: 10px 14px;
  border-left: 2px solid var(--acc);
  background: var(--surface);
  font-size: 0.8125rem;
  color: var(--ink2);
}

.sx-tip code {
  padding: 0.1em 0.38em;
  border-radius: 4px;
  background: var(--code-inline, var(--wash));
  font: 0.85em / 1.4 var(--mono);
  color: var(--ink);
}

.sx-panel {
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid var(--rule2);
  background: var(--surface);
  font-size: 0.8125rem;
  color: var(--ink2);

  &.is-open {
    border-color: var(--acc-border, var(--rule2));
    background: var(--acc-wash, var(--surface));
    color: var(--ink);
  }
}
</style>
