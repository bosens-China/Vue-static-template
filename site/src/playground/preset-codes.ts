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
  if (count.value > 0) {
    count.value -= 1
  }
}

function reset() {
  count.value = 0
}
</script>

<template>
  <section class="counter-card">
    <header class="card-head">
      <span class="tag">轻响应式组件</span>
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
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface);
  display: grid;
  gap: 16px;
}

.card-head {
  display: grid;
  gap: 6px;
}

.tag {
  width: fit-content;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  background: var(--primary-soft);
}

.card-head h2 {
  margin: 0;
  font-size: 18px;
}

.card-head p {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.meter {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--surface-muted);
}

.count {
  font-size: 32px;
  font-weight: 700;
  color: var(--primary);
}

.double {
  font-size: 13px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
}

.actions {
  display: flex;
  gap: 8px;
}

.btn {
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--primary-fg);
}

.ghost {
  margin-left: auto;
  color: var(--text-muted);
}
</style>`

export const STATIC_CARD_PRESET_CODE = `<script setup lang="ts">
const releaseTitle = '编译产物指标'
const releaseNote = '无 ref 与事件绑定时，编译器跳过 JS 生成，只输出语义化 HTML 与 CSS。'
const metrics = [
  { name: '客户端运行时', value: '0 B JS', desc: '静态页面不注入任何框架脚本' },
  { name: '作用域样式', value: '按需打标', desc: '只给匹配 scoped 选择器的节点添加 data-v-*' },
  { name: '交付格式', value: '原生现代 ES', desc: '保留现代语法、可读可格式化，可直接交给后端集成' },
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
.panel {
  display: grid;
  gap: 16px;
}

.panel-head {
  display: grid;
  gap: 6px;
}

.pill {
  width: fit-content;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  background: var(--primary-soft);
}

.panel-head h2 {
  margin: 0;
  font-size: 18px;
}

.panel-head p {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}

.card {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  display: grid;
  gap: 6px;
}

.value {
  font-size: 18px;
  font-weight: 700;
  color: var(--primary);
}

.card h3 {
  margin: 0;
  font-size: 14px;
}

.card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}
</style>`
