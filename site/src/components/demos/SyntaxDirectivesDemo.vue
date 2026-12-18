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
  <div class="syntax-demo space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <label :for="inputId" class="text-sm font-medium text-foreground">新增条目：</label>
      <input
        :id="inputId"
        ref="draftInput"
        v-model="draft"
        type="text"
        placeholder="输入内容后添加"
        class="syntax-input flex-1 min-w-[180px] max-w-xs px-3 py-1.5 rounded-lg text-sm"
      />
      <button
        type="button"
        class="syntax-primary px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer"
        @click="addItem"
      >
        添加
      </button>
      <button
        type="button"
        class="syntax-secondary px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer"
        @click="focusInput"
      >
        聚焦输入框
      </button>
    </div>

    <p class="text-xs font-medium text-primary m-0">{{ summary }}</p>

    <ul class="space-y-1.5 list-disc pl-5 text-sm text-foreground/85 m-0">
      <li v-for="item in items">{{ item }}</li>
    </ul>

    <div class="flex flex-wrap gap-2 pt-2 border-t border-border">
      <button
        type="button"
        class="syntax-secondary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
        @click="toggleHint"
      >
        切换 v-show 提示
      </button>
      <button
        type="button"
        class="syntax-secondary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
        @click="toggleDetail"
      >
        切换动态 v-if 面板
      </button>
    </div>

    <p v-show="showHint" class="syntax-banner rounded-lg px-3 py-2 text-xs m-0">
      v-show 通过 element.style.display 切换显示与隐藏。
    </p>

    <div v-if="showDetail" class="syntax-panel syntax-panel-open rounded-lg px-3 py-2.5 text-xs">
      动态 v-if 分支已挂载：点击后按需切换 DOM 节点。
    </div>
    <div v-else class="syntax-panel rounded-lg px-3 py-2.5 text-xs text-muted-foreground">
      动态 v-if 当前处于折叠状态（该初始分支在编译期直接写入 HTML）。
    </div>
  </div>
</template>

<style scoped>
.syntax-input {
  border: 1px solid hsl(var(--input));
  background-color: hsl(var(--background));
  color: hsl(var(--foreground));
}

.syntax-primary {
  border: none;
  background-color: hsl(var(--primary));
  color: hsl(var(--primary-foreground));

  &:hover {
    opacity: 0.9;
  }
}

.syntax-secondary {
  border: 1px solid hsl(var(--input));
  background-color: hsl(var(--background));
  color: hsl(var(--foreground));

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }
}

.syntax-banner {
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--secondary));
  color: hsl(var(--foreground));
}

.syntax-panel {
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--muted) / 0.5);

  &.syntax-panel-open {
    border-color: hsl(var(--primary) / 0.4);
    background-color: hsl(var(--primary-soft) / 0.7);
    color: hsl(var(--foreground));
  }
}
</style>
