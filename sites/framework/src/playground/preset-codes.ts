export const COUNTER_PRESET_CODE = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)
const statusText = computed(() =>
  count.value === 0 ? '已归零' : \`当前计数：\${count.value}（双倍 \${doubled.value}）\`,
)

function increment() {
  count.value += 1
}

function decrement() {
  if (count.value > 0) count.value -= 1
}

function reset() {
  count.value = 0
}
</script>

<template>
  <section class="counter-card">
    <header class="card-head">
      <span class="tag">0 B 共享运行时擦除</span>
      <h2>原生 ESM 计数器</h2>
      <p>{{ statusText }}</p>
    </header>
    <div class="meter">
      <span class="count">{{ count }}</span>
      <span class="double">2x = {{ doubled }}</span>
    </div>
    <div class="actions">
      <button type="button" class="btn" :disabled="count === 0" @click="decrement">-1</button>
      <button type="button" class="btn primary" @click="increment">+1</button>
      <button type="button" class="btn ghost" @click="reset">重置</button>
    </div>
  </section>
</template>

<style scoped>
.counter-card {
  max-width: 420px;
  margin: 0 auto;
  padding: 20px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  display: grid;
  gap: 16px;
}
.card-head { display: grid; gap: 6px; }
.tag {
  width: fit-content;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  background: var(--primary-soft);
}
.card-head h2 { margin: 0; font-size: 18px; }
.card-head p { margin: 0; font-size: 13px; color: var(--text-muted); }
.meter {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--surface-muted);
}
.count { font-size: 32px; font-weight: 700; color: var(--primary); }
.double { font-size: 13px; font-family: ui-monospace, monospace; color: var(--text-muted); }
.actions { display: flex; gap: 8px; }
.btn {
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  &:disabled { opacity: 0.45; cursor: not-allowed; }
}
.primary { background: var(--primary); border-color: var(--primary); color: var(--primary-fg); }
.ghost { margin-left: auto; color: var(--text-muted); }
</style>`

export const STATIC_CARD_PRESET_CODE = `<script setup lang="ts">
const releaseTitle = '编译产物指标'
const releaseNote = '无 ref 与事件绑定时，编译器跳过 JS 生成，只输出语义化 HTML 与 CSS。'
const metrics = [
  { name: '客户端运行时', value: '0 B JS', desc: '静态页面不注入任何框架脚本' },
  { name: '作用域样式', value: '按需打标', desc: '只给匹配 scoped 选择器的节点添加 data-v-*' },
  { name: '交付格式', value: '原生现代 ES', desc: '可读可格式化，可直接交给后端集成' },
]
</script>

<template>
  <section class="panel">
    <header class="panel-head">
      <span class="pill">0 B JS</span>
      <h2>{{ releaseTitle }}</h2>
      <p>{{ releaseNote }}</p>
    </header>
    <div class="grid">
      <article v-for="item in metrics" class="card">
        <div class="value">{{ item.value }}</div>
        <h3>{{ item.name }}</h3>
        <p>{{ item.desc }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.panel { display: grid; gap: 16px; }
.panel-head { display: grid; gap: 6px; }
.pill {
  width: fit-content;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  background: var(--primary-soft);
}
.panel-head h2 { margin: 0; font-size: 18px; }
.panel-head p { margin: 0; font-size: 13px; color: var(--text-muted); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.card {
  padding: 14px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  display: grid;
  gap: 6px;
}
.value { font-size: 18px; font-weight: 700; color: var(--primary); }
.card h3 { margin: 0; font-size: 14px; }
.card p { margin: 0; font-size: 12px; line-height: 1.5; color: var(--text-muted); }
</style>`

export const DYNAMIC_LIST_PRESET_CODE = `<script setup lang="ts">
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
function clearTasks() { tasks.value = [] }
function toggleHint() { showHint.value = !showHint.value }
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
      v-show 通过原生 display 切换；下方列表按需引入惰性 Proxy 内核。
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
.todo-box { display: grid; gap: 12px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 8px; }
.input {
  flex: 1; min-width: 160px; padding: 8px 10px; border-radius: 8px;
  border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 13px;
}
.btn {
  padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border);
  background: var(--surface); color: var(--text); font-size: 13px; font-weight: 600; cursor: pointer;
}
.primary { background: var(--primary); border-color: var(--primary); color: var(--primary-fg); }
.danger { color: var(--danger); }
.hint {
  margin: 0; padding: 10px 12px; border-radius: 8px;
  background: var(--primary-soft); color: var(--primary); font-size: 12px;
}
.summary { font-size: 13px; font-weight: 600; }
.list { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13px; }
.empty {
  padding: 14px; border-radius: 10px; border: 1px dashed var(--border);
  color: var(--text-muted); font-size: 13px; text-align: center;
}
</style>`

export const ERROR_DEMO_PRESET_CODE = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

// 故意使用禁止的 onMounted 生命周期钩子，观察编译诊断信息与定位。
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

const ZH_CODE_MAP: Record<string, string> = {
  counter: COUNTER_PRESET_CODE,
  'static-card': STATIC_CARD_PRESET_CODE,
  'dynamic-list': DYNAMIC_LIST_PRESET_CODE,
  'error-demo': ERROR_DEMO_PRESET_CODE,
}

export function getZhPresetCode(presetId: string): string {
  return ZH_CODE_MAP[presetId] ?? COUNTER_PRESET_CODE
}
