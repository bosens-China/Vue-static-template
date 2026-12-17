<script>
import snippets from '../../data/demo-snippets.json'
import {
  conditionalRenderHtml,
  dynamicListHtml,
  isolatedCountersHtml,
} from '../../data/highlighted-demos'
import DemoBlock from '../../components/DemoBlock.vue'
import Counter from '../../components/Counter.vue'

definePageMeta({
  title: '游乐场 · Vue Static Template',
  description:
    '在线体验 Vue Static Template 的轻响应式能力：多实例组件隔离、v-model、动态 v-for 和 v-if、v-show、useTemplateRef、useId 与 DemoBlock 源码预览。',
  lang: 'zh-CN',
})

const inputId = useId()
const noteInput = useTemplateRef('noteInput')

const showTip = ref(true)
const showDetail = ref(false)
const draft = ref('')
const latestCounterValue = ref(0)
const tasks = ref(['验证零水合注释静态展开', '验证多实例 Counter 状态隔离'])

const taskSummary = computed(() => `当前共 ${tasks.value.length} 条验证项`)

function toggleTip() {
  showTip.value = !showTip.value
}

function toggleDetail() {
  showDetail.value = !showDetail.value
}

function focusDraftInput() {
  noteInput.value?.focus()
}

function addTask() {
  const value = draft.value.trim()
  if (!value) return
  tasks.value = [...tasks.value, value]
  draft.value = ''
}

function clearTasks() {
  tasks.value = []
}

function handleCounterChange(nextValue: number) {
  latestCounterValue.value = nextValue
}
</script>

<template>
  <main class="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
    <header class="space-y-3">
      <div class="flex flex-wrap items-center gap-3">
        <span
          class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
        >
          Playground
        </span>
        <a
          href="../docs/introduction.html"
          class="text-xs text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 no-underline"
        >
          ← 返回文档
        </a>
      </div>
      <h1 class="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-50">
        轻响应式交互游乐场
      </h1>
      <p class="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
        以下示例均由可复用的
        <code>DemoBlock</code> 组件包裹，支持实时交互、源码预览和一键复制，各实例之间状态相互隔离。
      </p>
    </header>

    <DemoBlock
      title="1. 多实例组件隔离 + defineEmits + lodash-es"
      description="两个独立的 Counter 共享 assets/js/components/counter.js 和 assets/js/vendor/lodash-es.js，互不干扰。"
      badge="assets/js/components/counter.js"
      :code="snippets.isolatedCounters"
      :highlightedCode="isolatedCountersHtml"
    >
      <div class="space-y-4">
        <div class="flex flex-wrap gap-4">
          <Counter label="主计数器" :start="1" @change="handleCounterChange" />
          <Counter label="副计数器" :start="10" @change="handleCounterChange" />
        </div>
        <p class="text-sm text-slate-600 dark:text-slate-400">
          最近一次 emit 回调值：
          <strong class="text-emerald-700 dark:text-emerald-400">{{ latestCounterValue }}</strong>
        </p>
      </div>
    </DemoBlock>

    <DemoBlock
      title="2. 表单双向绑定、useId、useTemplateRef 与动态 v-for"
      description="验证 v-model、编译期 useId()、DOM 引用聚焦、computed 和 DocumentFragment 列表更新。"
      badge="v-model + v-for"
      :code="snippets.dynamicList"
      :highlightedCode="dynamicListHtml"
    >
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <label :for="inputId" class="text-sm font-medium text-slate-700 dark:text-slate-300">
            新增验证项：
          </label>
          <input
            :id="inputId"
            ref="noteInput"
            v-model="draft"
            type="text"
            placeholder="输入内容后点击添加"
            class="flex-1 min-w-[180px] max-w-xs px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm"
          />
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer border-none"
            @click="addTask"
          >
            添加
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm cursor-pointer"
            @click="focusDraftInput"
          >
            聚焦输入框
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm cursor-pointer"
            @click="clearTasks"
          >
            清空列表
          </button>
        </div>

        <p class="text-sm text-emerald-700 dark:text-emerald-400 font-medium">{{ taskSummary }}</p>

        <ul class="space-y-2 list-disc pl-5 text-sm text-slate-700 dark:text-slate-300">
          <li v-for="task in tasks">{{ task }}</li>
        </ul>
      </div>
    </DemoBlock>

    <DemoBlock
      title="3. v-show 样式切换与动态 v-if / v-else 按需挂载"
      description="v-show 切换 display 样式；动态 v-if 在初始 HTML 中只留空锚点，点击后按需创建 DOM。"
      badge="v-show + v-if"
      :code="snippets.conditionalRender"
      :highlightedCode="conditionalRenderHtml"
    >
      <div class="space-y-4">
        <div class="flex flex-wrap gap-3">
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-sm cursor-pointer border-none"
            @click="toggleTip"
          >
            切换 v-show 提示
          </button>
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-sm cursor-pointer"
            @click="toggleDetail"
          >
            切换动态 v-if 面板
          </button>
        </div>

        <p
          v-show="showTip"
          class="text-sm text-slate-700 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-900 rounded-lg p-3"
        >
          v-show 通过原生 element.style.display 切换显示与隐藏。
        </p>

        <div
          v-if="showDetail"
          class="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-4 text-sm text-emerald-900 dark:text-emerald-200"
        >
          动态 v-if 已展开：初始 HTML 中不预编译此节点，点击后按需创建挂载。
        </div>
        <div
          v-else
          class="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-400"
        >
          动态 v-if 当前处于折叠状态。
        </div>
      </div>
    </DemoBlock>
  </main>
</template>
