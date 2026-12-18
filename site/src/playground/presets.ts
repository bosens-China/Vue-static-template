import { COUNTER_PRESET_CODE, STATIC_CARD_PRESET_CODE } from './preset-codes'

export interface PlaygroundPreset {
  id: 'counter' | 'static-card' | 'dynamic-list' | 'error-demo'
  label: string
  badge: string
  summary: string
  code: string
}

const DYNAMIC_LIST_PRESET_CODE = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const draft = ref('')
const showHint = ref(true)
const tasks = ref(['验证纯 HTML 静态直出', '体验浏览器内即时编译'])

const countText = computed(() => \`当前共 \${tasks.value.length} 项任务\`)

function addTask() {
  const value = draft.value.trim()
  if (!value) return
  tasks.value = [...tasks.value, value]
  draft.value = ''
}

function clearTasks() {
  tasks.value = []
}

function toggleHint() {
  showHint.value = !showHint.value
}
</script>

<template>
  <section class="todo-box">
    <div class="toolbar">
      <input v-model="draft" type="text" class="input" placeholder="输入一条待办事项" />
      <button type="button" class="btn primary" @click="addTask">添加</button>
      <button type="button" class="btn" @click="toggleHint">切换提示</button>
      <button type="button" class="btn danger" @click="clearTasks">清空</button>
    </div>

    <p v-show="showHint" class="hint">
      v-show 通过原生 display 切换；下方列表通过 DocumentFragment 更新。
    </p>

    <div v-if="tasks.length === 0" class="empty">
      列表为空，输入内容后点击“添加”即可重新渲染。
    </div>
    <div v-else class="summary">{{ countText }}</div>

    <ul v-show="tasks.length > 0" class="list">
      <li v-for="task in tasks" class="item">{{ task }}</li>
    </ul>
  </section>
</template>

<style scoped>
.todo-box {
  display: grid;
  gap: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.input {
  flex: 1;
  min-width: 160px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}

.btn {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--primary-fg);
}

.danger {
  color: var(--danger);
}

.hint {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 12px;
}

.summary {
  font-size: 13px;
  font-weight: 600;
}

.list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 13px;
}

.empty {
  padding: 14px;
  border-radius: 10px;
  border: 1px dashed var(--border);
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}
</style>`

const ERROR_DEMO_PRESET_CODE = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

// 故意使用禁止的 onMounted 生命周期钩子，观察编译器的英文诊断信息。
// 修复方式：删掉 onMounted，直接把逻辑写在顶层，或改用 @click 事件函数。
const count = ref(0)

onMounted(() => {
  count.value = 1
})

function increment() {
  count.value += 1
}
</script>

<template>
  <button type="button" @click="increment">计数：{{ count }}</button>
</template>`

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'counter',
    label: '计数器',
    badge: '轻响应式',
    summary: 'ref、computed、@click 和 <style scoped> 编译为轻量原生 ESM。',
    code: COUNTER_PRESET_CODE,
  },
  {
    id: 'static-card',
    label: '纯静态卡片',
    badge: '0 B JS',
    summary: '静态常量数组与 v-for 在编译期直接展开为纯 HTML，产出 0 B JS。',
    code: STATIC_CARD_PRESET_CODE,
  },
  {
    id: 'dynamic-list',
    label: '动态列表',
    badge: 'v-model + v-for',
    summary: '综合体验 v-model、v-for、v-if / v-else 和 v-show。',
    code: DYNAMIC_LIST_PRESET_CODE,
  },
  {
    id: 'error-demo',
    label: '报错体验',
    badge: '严格校验',
    summary: '故意使用禁止的生命周期钩子，触发带行列号的英文编译诊断。',
    code: ERROR_DEMO_PRESET_CODE,
  },
]

export const PRESET_TABS = PLAYGROUND_PRESETS.map((item) => ({
  id: item.id,
  label: item.label,
  chip: item.id === 'static-card' ? item.badge : '',
}))

export const OUTPUT_TABS = [
  { id: 'preview', label: '实时预览' },
  { id: 'html', label: 'HTML 产物' },
  { id: 'css', label: 'CSS 产物' },
  { id: 'js', label: 'JS 产物' },
]

export const DEFAULT_PRESET_ID = PLAYGROUND_PRESETS[0]!.id
export const DEFAULT_PRESET_CODE = PLAYGROUND_PRESETS[0]!.code
export const DEFAULT_PRESET_SUMMARY = PLAYGROUND_PRESETS[0]!.summary
