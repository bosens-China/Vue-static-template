import type { DocEntry } from '../../doc-types'

export const reactivityDoc: DocEntry = {
  slug: 'reactivity',
  group: '核心指南',
  title: '轻响应式、组件通信和组合式函数',
  navTitle: '响应式与通信',
  summary:
    '局部交互沿用熟悉的 ref、computed 与 v-model，编译期按组件粒度自动切换 0 B 擦除或按需共享 ~3.7 KB 惰性深层 Proxy 内核，全程无 VDOM。',
  sections: [
    {
      id: 'reactivity-fundamentals',
      heading: 'ref() 和 computed()：双档按需编译',
      paragraphs: [
        '响应原语须从当前安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入。',
        '`.vue` 内禁止从 `vue` 导入运行时符号（纯 `import type` 允许），原语与宏须单变量独立声明。',
        '编译器按组件粒度自动选择以下两档，无需手动配置，详见 [响应式内核 API](../api/reactivity-core.html)：',
      ],
      table: {
        headers: ['编译档位', '触发条件', '运行时开销'],
        rows: [
          [
            '0 B 编译期擦除',
            '无逃逸的局部标量基本值 `ref()` / `computed()`',
            '0 B 运行时库，剥壳为普通 `let` 与精准 DOM 更新',
          ],
          [
            '惰性深层 Proxy 内核',
            'Object / Array / Map / Set 深层状态、引用逃逸、外部 `useXxx` 或 `watch` / `watchEffect`',
            '跨页共用单份 `reactivity-[hash].js`（gzip ~3.7 KB）',
          ],
        ],
      },
      codes: [
        {
          lang: 'vue',
          title: '输入 SFC（标量 ref + computed）',
          content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(1)
const doubled = computed(() => count.value * 2)

function handleAdd() {
  count.value++
}
</script>

<template>
  <p>{{ count }} × 2 = {{ doubled }}</p>
  <button type="button" @click="handleAdd">加 1</button>
</template>`,
        },
        {
          lang: 'js',
          title: '编译结果（0 B 擦除，无响应式内核）',
          content: `let count = 1
const doubled = () => count * 2
const p = document.querySelector('[data-ref="p-1"]')
const btn = document.querySelector('[data-ref="btn-1"]')

function update() {
  p.textContent = \`\${count} × 2 = \${doubled()}\`
}

btn.addEventListener('click', () => {
  count++
  update()
})`,
        },
      ],
    },
    {
      id: 'dynamic-conditionals-and-lists',
      heading: '动态 v-if、v-for 和 v-show',
      paragraphs: [
        '依赖 `ref()` 或 `computed()` 的 `v-if` 与 `v-for` 会预渲染首屏 HTML 并接管既有节点。动态 `v-if` 分离分支切换与内部局部更新；带 `:key` 的动态 `v-for` 按键值表复用真实 DOM 行节点与焦点。',
        '动态块支持编译期内联展开无状态子组件，也支持挂载单根有状态子组件并在切走或删行时自动清理。`defineAsyncComponent`、多根有状态子组件、复杂动态插槽与动态块内的 `useId()` 触发 `NO_COMPONENT_IN_DYNAMIC_BLOCK`，`<component :is>` 触发 `NO_DYNAMIC_COMPONENT`。',
      ],
      table: {
        headers: ['指令场景', '数据来源', '编译行为'],
        rows: [
          [
            '静态 v-if 和 v-for',
            'props、常量、静态 `.json`/`.ts`',
            '构建期展开为纯 HTML（0 B JS），假分支剪枝',
          ],
          [
            '动态 v-if 与带 :key 动态 v-for',
            '`ref()` 或 `computed()`',
            '分支局部更新与键值表 DOM 行复用',
          ],
          ['v-show', '`ref()` 或 `computed()`', '切换 `style.display`，适合保留状态的面板显隐'],
        ],
      },
      tip: {
        variant: 'warning',
        title: '可编辑动态列表须声明稳定 :key',
        body: '带输入框的动态 `v-for` 缺少 `:key` 会触发 `[UNKEYED_EDITABLE_V_FOR]` 告警并回退整段替换；会重排或中间增删的有状态子组件列表同样需要 `:key`。',
      },
    },
    {
      id: 'event-handling',
      heading: '事件处理和修饰符',
      paragraphs: [
        '事件统一写成 `@event`，右侧只接受具名函数（`@click="handleClick"`）或具名调用（`@click="selectTab(\'css\')"`，支持显式透传 `$event`，如 `@input="onInput($event)"`）。禁止内联赋值与匿名箭头函数（分别触发 `NO_INLINE_EVENT_ASSIGNMENT` 与 `NO_ANONYMOUS_EVENT_HANDLER`），确保编译后的原生函数名与源码一一对应。',
      ],
      table: {
        headers: ['修饰符', '作用', '常见场景'],
        rows: [
          ['`.prevent`', '调用 `event.preventDefault()`', '表单提交、链接拦截'],
          ['`.stop`', '调用 `event.stopPropagation()`', '防止点击穿透到外层容器'],
          ['`.once`', '绑定 `{ once: true }`', '单次埋点与一次性引导'],
        ],
      },
      code: {
        lang: 'vue',
        title: '具名事件处理与常用修饰符',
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
        '输入框、多行文本、复选框与下拉框均可直接 `v-model` 绑定到 `ref()`（`<input type="number">` 自动按数值转换）。需要直接调用原生 DOM API 时，使用 `useTemplateRef<T>(\'name\')`，编译为 `root.querySelector(\'[data-ref="name"]\')`。',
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
      heading: '自定义组件 v-model 和响应式 Props 同步',
      paragraphs: [
        '向子组件传递响应式 `ref` 或 `computed` 时，编译器自动生成 `{ update(nextProps) }` 句柄并按变更精确推送；静态传参仍保持 0 B 开销。',
        '自定义组件支持标准 Vue 3 `v-model="value"`、具名 `v-model:open="isOpen"` 及 `.trim` / `.number` 修饰符，在编译期解糖为 prop 与 `update:*` 回调。',
      ],
      code: {
        lang: 'vue',
        title: '父组件通过 v-model 驱动子组件',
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
      heading: '组合式函数和 watch / watchEffect',
      paragraphs: [
        '跨组件复用的交互逻辑抽成外部 `.ts` 模块，返回 `ref`/`computed` 的函数须遵循 `useXxx` 命名规范。常见状态与浏览器能力可直接安装 `@vue-static-template/use`（见 [Hooks 频道](../../hooks/overview.html)）。',
        "外部组合式函数会跨页去重并共享单份惰性深层 Proxy 内核：默认 `compact` 模式下合入 `assets/js/chunks/`（带哈希），开启 `build: { minify: false }` 或 `bundleStrategy: 'readable'` 时输出至 `assets/js/composables/<name>.js`。",
        '编写时请从 `@vue-static-template/core/reactivity`（或当前安装包）导入原语而非 `vue`。遇到语法拦截可查阅 [编译限制和报错速查](./troubleshooting.html)。',
      ],
      codes: [
        {
          lang: 'ts',
          title: 'src/composables/useDark.ts',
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
          title: 'src/components/ThemeToggle.vue',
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
    },
    {
      id: 'reactivity-decision',
      heading: '常见场景选型表',
      paragraphs: ['按需求选择单一推荐原语，控制页面客户端 JS 体积：'],
      table: {
        headers: ['需求场景', '优先推荐', 'JS 产出与说明'],
        rows: [
          ['纯静态展示与循环', '顶层常量 / `.ts` 数据', '0 B 页面交互 JS'],
          ['派生计算值', '`computed()`', '局部标量保持 0 B 运行时擦除'],
          ['一次性 DOM 操作', '`useTemplateRef()`', '内置原语，保持 0 B 擦除'],
          ['监听状态变化', '`watch()`', '接入共享信号内核；简单场景优先事件回调'],
          ['多依赖副作用', '`watchEffect()`', '清理用 `onCleanup` 或 `onWatcherCleanup`'],
          ['第三方 DOM 挂载', '`useElementEffect`', '来自 `@vue-static-template/use`'],
          ['自定义双向绑定', '`defineModel()`', '接入共享信号内核，对应父组件 `v-model`'],
          ['跨组件 / 跨页状态', '`defineStore()`', '来自 `@vue-static-template/use`，支持持久化'],
          ['大型非首屏交互组件', '`defineAsyncComponent()`', '配合 `hydrateOnVisible` 延迟加载'],
          ['普通业务代码', '避免 `effect()`', '同步执行且无批处理，仅供编译器底层使用'],
        ],
      },
    },
  ],
}
