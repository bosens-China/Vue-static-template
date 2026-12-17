<script>
import snippets from '../../data/demo-snippets.json'
import {
  conditionalRenderHtml,
  dynamicListHtml,
  isolatedCountersHtml,
  shadcnUiKitHtml,
} from '../../data/highlighted-demos'
import DemoBlock from '../../components/DemoBlock.vue'
import Counter from '../../components/Counter.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiCard from '../../components/ui/UiCard.vue'
import UiAlert from '../../components/ui/UiAlert.vue'
import UiDialog from '../../components/ui/UiDialog.vue'
import UiAccordion from '../../components/ui/controls/UiAccordion.vue'
import UiPopover from '../../components/ui/controls/UiPopover.vue'
import UiTabs from '../../components/ui/controls/UiTabs.vue'
import UiSwitch from '../../components/ui/controls/UiSwitch.vue'

definePageMeta({
  title: '游乐场 · Vue Static Template',
  description:
    '在线体验 Vue Static Template 的零运行时 UI 组件与轻响应式能力：多实例组件隔离、v-model、动态 v-for 和 v-if、v-show、useTemplateRef 和 useId。',
  lang: 'zh-CN',
})

const uiFaqItems = [
  {
    title: 'UiAccordion 与 UiPopover 真的零 JS 吗？',
    content:
      '是的。UiAccordion 使用 HTML5 原生 details[name] 互斥折叠，UiPopover 使用原生 popover="auto" 与 popovertarget，构建产物均为 0 B JS。',
    open: true,
  },
  {
    title: '深浅色模式与 Lucide 图标如何工作？',
    content:
      '全站采用 Vue 翡翠绿主题的 shadcn 语义 CSS 变量，搭配 UnoCSS presetIcons（Lucide）纯 CSS 图标，切换深浅色无需额外图标运行时。',
  },
]

const inputId = useId()
const noteInput = useTemplateRef('noteInput')

const showTip = ref(true)
const showDetail = ref(false)
const draft = ref('')
const latestCounterValue = ref(0)
const autoSave = ref(true)
const tasks = ref(['验证零水合注释静态展开', '验证多实例 Counter 状态隔离'])

const taskSummary = computed(() => `当前共 ${tasks.value.length} 条验证项`)
const autoSaveStatus = computed(() =>
  autoSave.value ? '回调状态：已开启自动保存' : '回调状态：已关闭自动保存',
)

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

function handleAutoSaveChange(checked: boolean) {
  autoSave.value = checked
}
</script>

<template>
  <main class="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
    <header class="space-y-3">
      <div class="flex flex-wrap items-center gap-3">
        <UiBadge variant="soft">Playground</UiBadge>
        <a
          href="../docs/introduction.html"
          class="text-xs text-muted-foreground hover:text-primary no-underline"
        >
          ← 返回文档
        </a>
      </div>
      <h1 class="text-3xl sm:text-4xl font-extrabold text-foreground m-0">
        轻响应式与零运行时 UI 游乐场
      </h1>
      <p class="text-sm sm:text-base text-muted-foreground leading-relaxed m-0">
        以下示例均由可复用的
        <code>DemoBlock</code>
        组件包裹，支持实时交互、源码预览和一键复制，各实例之间状态相互隔离。
      </p>
    </header>

    <DemoBlock
      title="1. 零运行时 UI 组件演示（shadcn 语义变量 + 原生 HTML5）"
      description="UiButton、UiBadge、UiCard、UiAlert、UiAccordion 和 UiPopover 均为 0 B JS；UiDialog、UiTabs 与 UiSwitch 仅编译轻量原生 ESM。"
      badge="Zero-Runtime UI Kit"
      :code="snippets.shadcnUiKit"
      :highlightedCode="shadcnUiKitHtml"
    >
      <div class="space-y-6">
        <div class="flex flex-wrap items-center gap-2.5">
          <UiButton>Primary</UiButton>
          <UiButton variant="secondary">Secondary</UiButton>
          <UiButton variant="outline">Outline</UiButton>
          <UiButton variant="ghost">Ghost</UiButton>
          <UiButton variant="destructive">Destructive</UiButton>
          <UiBadge variant="soft">0 B JS</UiBadge>
          <UiBadge variant="outline">UnoCSS</UiBadge>
        </div>

        <UiCard
          title="零运行时 UiCard"
          description="基于语义 CSS 变量与具名插槽编译的纯静态卡片容器，不输出任何浏览器脚本。"
        >
          <p class="text-sm text-muted-foreground leading-relaxed m-0">
            UiCard 同时支持默认插槽、#header 与 #footer，未传入内容时由 CSS
            <code>empty:hidden</code> 自动折叠多余间距。
          </p>
          <template #footer>
            <UiBadge variant="soft">0 B JS</UiBadge>
            <UiBadge variant="outline">Named Slots</UiBadge>
          </template>
        </UiCard>

        <UiAlert
          variant="accent"
          title="深浅色与纯 CSS 图标"
          description="点击顶栏的太阳/月亮图标按钮可实时切换浅色与深色模式，所有图标均由 UnoCSS presetIcons + Lucide 编译为纯 CSS。"
        />

        <div class="flex flex-wrap items-center gap-3">
          <UiDialog
            title="原生 HTML5 Dialog"
            description="基于 <dialog> 与 showModal()，支持点击遮罩和按 ESC 关闭。"
            triggerLabel="打开原生 Dialog"
          >
            <p class="m-0">
              本弹窗不依赖 Radix 或 Vue Teleport，组件脚本仅 0.8 kB 左右，且保留完整无障碍键盘行为。
            </p>
          </UiDialog>

          <UiPopover triggerLabel="打开零 JS Popover" title="原生 Popover API">
            由浏览器顶层渲染层原生托管，点击空白处或按 ESC 自动收起，无需一行 JavaScript。
          </UiPopover>
        </div>

        <UiAccordion :items="uiFaqItems" />

        <UiTabs tab1Label="设计理念" tab2Label="产物结构" tab3Label="可访问性">
          <template #tab1>
            通过语义 CSS 变量与原生 HTML5 标签组合，在保持 shadcn
            视觉质感的同时彻底移除前端框架运行时。
          </template>
          <template #tab2>
            所有样式归集至 assets/css/，交互脚本按组件拆分至
            assets/js/components/，纯静态组件不输出任何 JS 文件。
          </template>
          <template #tab3>
            UiTabs 输出完整的 role="tablist"、role="tab" 与动态 aria-selected；UiSwitch 输出
            role="switch" 与 aria-checked。
          </template>
        </UiTabs>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <UiSwitch label="启用自动保存" :checked="true" @change="handleAutoSaveChange" />
          <span class="text-xs text-muted-foreground">{{ autoSaveStatus }}</span>
        </div>
      </div>
    </DemoBlock>

    <DemoBlock
      title="2. 多实例组件隔离 + defineEmits + lodash-es"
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
        <p class="text-sm text-muted-foreground m-0">
          最近一次 emit 回调值：
          <strong class="text-primary">{{ latestCounterValue }}</strong>
        </p>
      </div>
    </DemoBlock>

    <DemoBlock
      title="3. 表单双向绑定、useId、useTemplateRef 与动态 v-for"
      description="验证 v-model、编译期 useId()、DOM 引用聚焦、computed 和 DocumentFragment 列表更新。"
      badge="v-model + v-for"
      :code="snippets.dynamicList"
      :highlightedCode="dynamicListHtml"
    >
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <label :for="inputId" class="text-sm font-medium text-foreground">新增验证项：</label>
          <input
            :id="inputId"
            ref="noteInput"
            v-model="draft"
            type="text"
            placeholder="输入内容后点击添加"
            class="flex-1 min-w-[180px] max-w-xs px-3 py-1.5 rounded-lg border border-input bg-background text-foreground text-sm"
          />
          <button
            type="button"
            title="添加验证项"
            aria-label="添加验证项"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium cursor-pointer border-none hover:opacity-90"
            @click="addTask"
          >
            <span class="i-lucide-plus text-sm" aria-hidden="true"></span>
            <span>添加</span>
          </button>
          <button
            type="button"
            title="聚焦输入框"
            aria-label="聚焦输入框"
            class="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground hover:text-primary hover:border-primary cursor-pointer"
            @click="focusDraftInput"
          >
            <span class="i-lucide-focus text-base" aria-hidden="true"></span>
          </button>
          <button
            type="button"
            title="清空列表"
            aria-label="清空列表"
            class="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground hover:text-destructive hover:border-destructive cursor-pointer"
            @click="clearTasks"
          >
            <span class="i-lucide-trash-2 text-base" aria-hidden="true"></span>
          </button>
        </div>

        <p class="text-sm text-primary font-medium m-0">{{ taskSummary }}</p>

        <ul class="space-y-2 list-disc pl-5 text-sm text-foreground/85 m-0">
          <li v-for="task in tasks">{{ task }}</li>
        </ul>
      </div>
    </DemoBlock>

    <DemoBlock
      title="4. v-show 样式切换与动态 v-if / v-else 首屏预渲染"
      description="v-show 切换 display 样式；动态 v-if 根据初始 ref 在构建期直出首屏分支，点击后按需切换 DOM。"
      badge="v-show + v-if"
      :code="snippets.conditionalRender"
      :highlightedCode="conditionalRenderHtml"
    >
      <div class="space-y-4">
        <div class="flex flex-wrap gap-2.5">
          <button
            type="button"
            title="切换 v-show 提示"
            aria-label="切换 v-show 提示"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium cursor-pointer border-none hover:opacity-90"
            @click="toggleTip"
          >
            <span v-show="showTip" class="i-lucide-eye-off text-sm" aria-hidden="true"></span>
            <span v-show="!showTip" class="i-lucide-eye text-sm" aria-hidden="true"></span>
            <span>切换 v-show</span>
          </button>
          <button
            type="button"
            title="切换动态 v-if 面板"
            aria-label="切换动态 v-if 面板"
            class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-input bg-background text-foreground text-sm font-medium cursor-pointer hover:bg-accent"
            @click="toggleDetail"
          >
            <span class="i-lucide-layers text-sm text-primary" aria-hidden="true"></span>
            <span>切换 v-if</span>
          </button>
        </div>

        <p
          v-show="showTip"
          class="text-sm text-foreground bg-secondary border border-border rounded-lg p-3 m-0"
        >
          v-show 通过原生 element.style.display 切换显示与隐藏。
        </p>

        <div
          v-if="showDetail"
          class="rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm text-foreground"
        >
          动态 v-if 已展开：首屏直出初始为真的分支，点击后按需切换挂载。
        </div>
        <div
          v-else
          class="rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground"
        >
          动态 v-if 当前处于折叠状态。
        </div>
      </div>
    </DemoBlock>
  </main>
</template>
