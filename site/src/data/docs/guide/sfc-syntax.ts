import type { DocEntry } from '../../doc-types'

export const sfcSyntaxDocs: DocEntry[] = [
  {
    slug: 'syntax',
    group: '开发指南',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    title: '模板、插槽和静态语法',
    summary:
      '只保留 Vue 3.5 最清晰的一套静态写法：脚本块、外部类型宏、原生 CSS、属性绑定、静态条件循环，以及静态动态插槽名和编译期唯一 ID。',
    sections: [
      {
        id: 'script-and-style-blocks',
        heading: '脚本块、样式块与类型化宏的唯一写法',
        paragraphs: [
          '组件统一使用 `<script setup lang="ts">` 与现代原生 CSS（纯展示组件可省略脚本块），对齐 Vue 3 SFC 语法与 Volar、TypeScript、Oxlint 和 Oxfmt 工具链（不依赖也不劫持 `vue` 运行时包）。',
          '`defineProps<...>()` 与 `defineEmits<...>()` 完整支持内联类型以及本地或跨文件导入的 `interface`、`type`、`extends` 和交叉类型。',
        ],
        compare: {
          left: {
            title: '唯一允许的规范写法',
            badge: '推荐',
            tone: 'positive',
            items: [
              '脚本块：`<script setup lang="ts">`（纯静态组件可省略）。',
              '样式块：`<style>` 或 `<style scoped>` 搭配原生 CSS 与 UnoCSS。',
              'Props / Emits：`defineProps<T>()` 解构默认值与 `defineEmits<T>()`。',
            ],
          },
          right: {
            title: '会被编译器拦截的写法',
            badge: '禁止',
            tone: 'negative',
            items: [
              '裸 `<script>`、`<script setup>`（缺 `lang="ts"`）、顶层 `await`、Options API 与 JSX/TSX。',
              '`<style lang="scss">`、`<style lang="less">` 和 `<style module>`。',
              '`withDefaults()`、`defineProps([...])` 和 `defineProps({...})`。',
            ],
          },
        },
        code: {
          lang: 'vue',
          title: '标准 SFC 结构、跨文件导入类型与 Vue 3.5 解构默认值',
          content: `<script setup lang="ts">
import type { CardProps } from '@/types/card'

const { title, count = 0 } = defineProps<CardProps>()
</script>

<template>
  <section class="card">
    <h2>{{ title }}</h2>
    <p>初始计数：{{ count }}</p>
  </section>
</template>

<style scoped>
.card {
  border: 1px solid hsl(var(--border));

  & h2 {
    font-weight: 700;
  }
}
</style>`,
        },
      },
      {
        id: 'interpolation-and-bind',
        heading: '文本插值和属性绑定',
        paragraphs: [
          '文本输出统一使用双花括号 `{{ expr }}`。静态数据在编译期直接展开并自动转义，避免意外的 HTML 注入。',
          '需要插入构建期生成的可信 HTML（如 Shiki 代码高亮或 Markdown 解析结果）时，直接使用 `v-html`。',
          '属性绑定统一使用冒号简写 `:attr="expr"`、Vue 3.4 同名简写 `:href` 和对象展开 `v-bind="obj"`。`:class` 和 `:style` 的对象与数组写法同样完整支持。',
        ],
        code: {
          lang: 'vue',
          title: '插值、同名简写和 v-bind 批量展开',
          content: `<script setup lang="ts">
const href = 'https://vuejs.org'
const isActive = true
const linkAttrs = { target: '_blank', rel: 'noopener' }
</script>

<template>
  <a :href :class="{ 'text-primary': isActive }" v-bind="linkAttrs">
    访问 Vue 3 官网
  </a>
</template>`,
        },
        table: {
          headers: ['模板能力', '唯一写法', '不支持的旧写法'],
          rows: [
            ['文本插值', '`{{ expr }}`', '`v-text`'],
            [
              '属性绑定',
              '`:href="url"`、同名简写 `:href`、`v-bind="obj"`',
              '`v-bind:href="url"` 和动态参数 `:[attr]`',
            ],
            ['HTML 注入', '`v-html="compiledHtml"`', '把不可信的用户输入直接拼进 HTML'],
          ],
        },
      },
      {
        id: 'static-branching-and-lists',
        heading: '静态条件渲染和列表展开',
        paragraphs: [
          '当 `v-if`、`v-else-if`、`v-else` 或 `v-for` 只依赖 `defineProps`、顶层常量或静态导入的 `.json` 和 `.ts` 数据时，编译器会在构建期直接展开成最终 HTML。',
          '这一步产出 **0 B JS**。当静态 `v-if` 分支条件为假时，分支内引用的子组件连同它的 CSS 和 JS 也会被一并剪枝，不会输出多余文件。',
        ],
        code: {
          lang: 'vue',
          title: '编译期直接展开，假分支子组件自动剪枝',
          content: `<script setup lang="ts">
const { showBanner = false } = defineProps<{ showBanner?: boolean }>()
const tags = ['SSG', 'Zero VDOM', 'Readable Output']
</script>

<template>
  <p v-if="showBanner">限时活动进行中</p>
  <ul class="flex gap-2">
    <li v-for="tag in tags">{{ tag }}</li>
  </ul>
</template>`,
        },
      },
      {
        id: 'slots-fallthrough-and-useid',
        heading: '插槽、静态动态槽位名、单根透传和 useId',
        paragraphs: [
          '组件插槽统一使用 `#header` 和 `#default="{ item }"` 简写，不再支持旧版 `v-slot:` 或 `slot="..."`。在组件内部，除了 `<slot name="header">`，还支持静态表达式动态槽位名 `<slot :name="tab.id" />`（常用于选项卡和表格列分发；依赖响应式 `ref` 的运行时动态槽位名仍会在编译期报错）。',
          '纯静态子组件只有一个根元素时，调用方传入的 `class`、`:disabled` 或 `@click` 会自动透传到根元素上。包括静态 `v-if` 和 `v-else` 各自单根（如在 `<a>` 和 `<button>` 之间二选一）的场景，子组件自身依然保持 **0 B JS**。',
          '需要为 `<label for>`、ARIA 属性或 HTML5 `popovertarget` 生成唯一 ID 时，直接调用 `useId()`。它在编译期替换为稳定的短字符串，不需要浏览器运行时。',
        ],
        code: {
          lang: 'vue',
          title: '静态动态槽位名与编译期 useId',
          content: `<script setup lang="ts">
import { useId } from 'vite-plugin-vue-static'

const { tabs } = defineProps<{ tabs: Array<{ id: string; label: string }> }>()
const inputId = useId()
</script>

<template>
  <label :for="inputId">订阅邮箱</label>
  <input :id="inputId" type="email" placeholder="you@example.com" />

  <section v-for="tab in tabs">
    <h3>{{ tab.label }}</h3>
    <slot :name="tab.id" />
  </section>
</template>`,
        },
      },
    ],
  },
  {
    slug: 'reactivity',
    group: '开发指南',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    title: '轻响应式、组件通信和组合式函数',
    summary:
      '当静态页面需要局部交互时，掌握 ref、computed、动态分支循环、原生表单与自定义组件 v-model、父到子响应式 props 同步，以及按需轻信号组合式函数。',
    sections: [
      {
        id: 'reactivity-fundamentals',
        heading: 'ref() 和 computed()：无 VDOM 的细粒度更新',
        paragraphs: [
          '简单交互组件直接使用 `ref()` 和 `computed()`，编译期自动按组件粒度选择 0 B 擦除或按需共享轻信号内核，全程不引入虚拟 DOM。',
        ],
        diagram: 'reactivity-modes',
        code: {
          lang: 'vue',
          title: 'ref() 和 computed() 编译为精准的局部更新',
          content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)
const label = computed(() => \`当前值 \${count.value}，双倍 \${doubled.value}\`)

function handleAdd() {
  count.value++
}
</script>

<template>
  <p>{{ label }}</p>
  <button type="button" @click="handleAdd">加 1</button>
</template>`,
        },
        tip: {
          title: '三档按需 0 B 擦除与深层 Proxy 信号切换',
          body: "须从当前安装包（vite-plugin-vue-static、@vue-static-template/node、@vue-static-template/core 或 @vue-static-template/core/reactivity）显式导入响应式原语和编译期宏，.vue 内禁止从 'vue' 导入运行时符号（纯 import type 允许）。原语和宏须单变量独立声明；useId、useTemplateRef 和 definePageMeta 仅限 .vue <script setup> 内使用。无逃逸的局部标量 ref / computed 保持 0 B 擦除；涉及 Object、Array、Map、Set 深层状态、引用逃逸、外部 useXxx 或 watch / watchEffect 时自动共享单份惰性深层 Proxy 内核（Tree-shaking 后 gzip 约 3.7 KB）。",
        },
      },
      {
        id: 'dynamic-conditionals-and-lists',
        heading: '动态 v-if、v-for 和 v-show',
        paragraphs: [
          '当 `v-if` 或 `v-for` 依赖 `ref()` 或 `computed()` 时，若初始状态可静态求值且顶层初始化未改写状态，编译器直接预渲染首屏 HTML 并接管既有节点。动态 `v-if` 分离分支切换与内部局部更新（分支未变时保留同分支 `<input>` 节点与焦点）；带 `:key` 的动态 `v-for` 按键值表复用真实 DOM 行节点与焦点。',
          '动态 `v-if` 与 `v-for` 支持编译期内联展开无状态子组件（保留 `defineProps` 默认值、`defineEmits`、插槽与 `<style scoped>` 隔离，零额外组件 JS），也支持挂载单根有状态子组件，并在切换分支或删行时自动清理。`defineAsyncComponent`、多根有状态子组件、复杂动态插槽和动态挂载模板内的 `useId()` 触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`，`<component :is>` 触发 `NO_DYNAMIC_COMPONENT`。',
        ],
        table: {
          headers: ['指令场景', '数据来源', '编译产物', '首屏与保活表现'],
          rows: [
            [
              '静态 v-if 和 v-for',
              'props、常量、静态 .json 和 .ts',
              '纯 HTML，0 B JS，假分支完全剪枝',
              '构建期展开，零运行时开销',
            ],
            [
              '动态 v-if 与带 :key 动态 v-for',
              'ref() 或 computed()',
              '分支局部更新与零 VDOM 键值表 DOM 行复用',
              '初始态预渲染接管，保留输入框焦点与选区',
            ],
            [
              'v-show',
              'ref() 或 computed()',
              '切换元素 style.display',
              '保留 DOM 状态，适合需要保留状态的面板显隐',
            ],
          ],
        },
        tip: {
          title: '可编辑动态列表请始终声明稳定 :key',
          body: '带输入框的动态 v-for 须绑定稳定唯一的 :key 以复用行节点和焦点（缺省 :key 会触发 [UNKEYED_EDITABLE_V_FOR] 告警并回退整段替换）。有状态子组件按 :key 复用实例，缺省时按位置复用，会重排或中间增删的列表同样需要 :key。',
        },
      },
      {
        id: 'event-handling',
        heading: '事件处理和 3 个常用修饰符',
        paragraphs: [
          '事件统一写成 `@event`，右侧只接受具名函数（`@click="handleClick"`）或具名调用（`@click="selectTab(\'css\')"`）。禁止内联赋值与匿名箭头函数（如 `@click="query = \'\'"` 或 `@click="count++"` 会触发 `NO_INLINE_EVENT_ASSIGNMENT`），必须抽成具名处理函数，使编译后的原生函数名与源码一一对应。',
        ],
        cards: {
          columns: 3,
          items: [
            {
              icon: 'i-lucide-shield-check',
              title: '.prevent',
              badge: '默认行为',
              tone: 'primary',
              description: '调用 `event.preventDefault()`，常用于表单提交与链接拦截。',
            },
            {
              icon: 'i-lucide-hand',
              title: '.stop',
              badge: '事件冒泡',
              tone: 'info',
              description: '调用 `event.stopPropagation()`，避免点击穿透到外层容器。',
            },
            {
              icon: 'i-lucide-repeat-1',
              title: '.once',
              badge: '单次触发',
              tone: 'neutral',
              description: '绑定 `{ once: true }`，事件仅触发一次后自动解除监听。',
            },
          ],
        },
        code: {
          lang: 'vue',
          title: '具名事件函数和修饰符',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const activeTab = ref('html')

function handleSubmit() {
  // 提交表单
}

function selectTab(name: string) {
  activeTab.value = name
}

function trackFirstClick() {
  // 只记录一次点击
}
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <button type="button" @click.stop="selectTab('css')">切换 CSS</button>
    <button type="button" @click.once="trackFirstClick">首次埋点</button>
  </form>
</template>`,
        },
      },
      {
        id: 'forms-and-template-refs',
        heading: '表单 v-model 和模板引用',
        paragraphs: [
          '常见表单元素（输入框、多行文本、复选框和下拉框）都可以直接用 `v-model` 双向绑定到 `ref()`（`<input type="number">` 自动按数值转换）。',
          "需要直接操作原生 DOM（例如调用 `focus()` 或 `<dialog>` 的 `showModal()`）时，使用 Vue 3.5 的 `useTemplateRef<T>('name')`。编译后会输出 `root.querySelector('[data-ref=\"name\"]')`。",
          '下面的示例结合了 `v-model`、`useId`、`useTemplateRef`、`v-show` 和动态列表，点右上角可以展开查看编译产物。',
        ],
        demo: {
          id: 'syntax-directives',
          title: '交互示例：表单、模板引用和动态列表',
          description:
            '输入文字添加条目、点击聚焦输入框或切换条件面板；点击右上角可对照编译后的 HTML、CSS 和 JS。',
          badge: 'Directives Demo',
          sourcePath: 'components/demos/SyntaxDirectivesDemo.vue',
          defaultExpanded: false,
        },
      },
      {
        id: 'component-v-model-and-props-sync',
        heading: '自定义组件 v-model 和父到子响应式 Props 同步',
        paragraphs: [
          '向子组件传递响应式 `ref` 或 `computed`（如 `:open="isOpen"`）时，编译器会自动为该子组件生成 `{ update(nextProps) }` 同步句柄，只在对应状态变化时精确推送给子组件；静态传参仍保持 0 B 零开销。',
          '自定义组件同样支持标准 Vue 3 `v-model="value"` 与具名 `v-model:open="isOpen"`，以及 `.trim` 和 `.number` 修饰符。编译器会在编译期将其解糖为对应 prop 和 `update:*` 回调，并联动子组件的 `update()` 同步。',
        ],
        code: {
          lang: 'vue',
          title: '父组件使用 v-model:open 和响应式 prop 驱动子弹窗',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import EditDrawer from '@/components/EditDrawer.vue'

const drawerOpen = ref(false)
const keyword = ref('')

function openDrawer() {
  drawerOpen.value = true
}
</script>

<template>
  <button type="button" @click="openDrawer">编辑配置</button>
  <EditDrawer v-model:open="drawerOpen" v-model.trim="keyword" />
</template>`,
        },
      },
      {
        id: 'composables-and-watch',
        heading: '组合式函数（Composable）和 watch / watchEffect',
        paragraphs: [
          '多个组件需要复用带状态的交互逻辑（如 `useClipboard`、`useDark` 和 `useDialog`）时，可抽成外部 `.ts` 组合式函数并导入。返回 `ref` / `computed` 的浏览器组合式函数须严格遵循 `useXxx`（`/^use[A-Z]/`）命名规范，否则编译器会将其按构建期静态数据求值并在序列化失败时报错提示。',
          '常见浏览器、状态和异步场景无需手写样板代码，可按需安装 `@vue-static-template/use`（提供 `defineStore`、`useEventListener`、`useClickOutside`、`useLocalStorage`、`useDebounce` 和 `useAsyncAction` 等组合式函数，零 `vue` 依赖并在作用域销毁时自动清理副作用），完整签名与选项见 API 参考 `@vue-static-template/use`（`/api/use.html`）。',
          '编译器采用**三档按需切换**策略：纯静态页 0 B JS；局部无逃逸的标量 `ref`、`computed` 组件保持 0 B 运行时；当 `ref` 持有 Object、Array、`Map`、`Set` 深层状态、存在引用逃逸，或调用外部 `use*` 组合式函数、`watch()` 与 `watchEffect()` 时，自动接入单份共享的惰性深层 `Proxy` 信号内核（`@vue-static-template/core/reactivity`，Vite 按需 Tree-shaking 后 `gzip` 约 3.7 KB），模板绑定编译为精准 DOM `effect(() => ...)`，依然不含 VDOM。',
          "用户编写的组合式函数会跨页去重并输出到 `assets/js/composables/<name>.js`（保持可读排版），本地 `ref()` 与 `useTemplateRef()` 在该模式下保留 `{ value }` 形态，可以直接传进组合式函数；`.ts`/`.js` 组合式函数（含零 VDOM 组件库）请从 `@vue-static-template/core/reactivity` 或框架安装包导入响应式原语而非 `'vue'`，以确保 Dev（`optimizeDeps`）与 Build 共享同一内核实例。如果遇到不支持的语法报错，可查阅“编译限制和报错速查”一章。",
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/composables/useDark.ts（跨组件复用逻辑）',
            content: `import { ref, watch } from 'vite-plugin-vue-static'

export function useDark(storageKey = 'theme') {
  const isDark = ref(document.documentElement.classList.contains('dark'))

  watch(isDark, (dark) => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem(storageKey, dark ? 'dark' : 'light')
  })

  function toggle() {
    isDark.value = !isDark.value
  }

  return { isDark, toggle }
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/ThemeToggle.vue（按需接入轻信号内核）',
            content: `<script setup lang="ts">
import { computed } from 'vite-plugin-vue-static'
import { useDark } from '@/composables/useDark'

const { isDark, toggle } = useDark()
const label = computed(() => (isDark.value ? '切换为浅色' : '切换为深色'))
</script>

<template>
  <button type="button" :aria-label="label" @click="toggle">
    {{ isDark ? '浅色' : '深色' }}
  </button>
</template>`,
          },
        ],
        tip: {
          title: '为什么不把组合式函数直接内联复制到每个组件？',
          body: '把组合式函数编译为共享的 assets/js/composables/*.js 并共用单份 Tree-shaking 后 gzip 约 3.7 KB 的 reactivity-[hash].js，既能支撑对象与集合的深层响应式，又能避免多组件复用时的代码膨胀并跨页强缓存。',
        },
      },
    ],
  },
]
