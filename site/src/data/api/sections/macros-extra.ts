import type { DocSection } from '../../doc-types'

export const macrosExtraSections: DocSection[] = [
  {
    id: 'ref-and-computed',
    heading: 'ref() 和 computed()',
    badge: '轻响应式',
    signature: {
      lang: 'ts',
      title: '轻响应式原语',
      content: `function ref<T>(value: T): Ref<T>
function ref<T = undefined>(): Ref<T | undefined>
function shallowRef<T>(value: T): ShallowRef<T>
function shallowRef<T = undefined>(): ShallowRef<T | undefined>
function computed<T>(getter: () => T): ComputedRef<T>`,
    },
    paragraphs: [
      "`ref(initial)` 和 `computed(() => expr)` 须从当前已安装包（`vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity`）显式导入；`.vue` 内禁止从 `'vue'` 导入运行时符号（仅允许纯 `import type`）。当局部 `ref` 初值与后续写入均为标量基本值且无引用逃逸、`computed` 纯局部可内联时，编译器在构建期擦除导入语句并降维为作用域消歧后的原生 JS（0 B 运行时）。",
      '当 `ref` 持有普通 Object、Array、`Map` 或 `Set`（含深层属性或集合方法修改）、存在引用逃逸，或组件使用了外部 `useXxx` 组合式函数、`watch()` 与 `watchEffect()` 时，会自动切换至单份共享的惰性深层 `Proxy` 信号内核（`@vue-static-template/core/reactivity`，Vite 按需 Tree-shaking 后 `gzip` 约 3.7 KB）。此时 `ref` 和 `computed` 保留真实 `{ value }` 形态（普通对象嵌套 `Ref` 自动解包，数组、`Map` 和 `Set` 内保留显式 `.value`），可直接传入组合式函数或在 Vitest 单元测试中运行。',
    ],
    table: {
      headers: ['原语', '标量擦除模式（0 B 运行时）', '惰性深层 Proxy 信号模式'],
      rows: [
        [
          'ref(value)',
          '局部标量降维为 let count = 0 与合并连续更新的 updateCount()',
          '支持标量及 Object / Array / Map / Set 惰性深层 Proxy 追踪，自动通知 DOM effect 与 watch',
        ],
        [
          'computed(() => expr)',
          '降维为普通 getter 函数 const getDouble = () => count * 2',
          '带两层异常恢复的懒计算缓存 ComputedRef，依赖变化时自动失效重算',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：ref() 和 computed() 组合使用',
      content: `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const count = ref(0)
const isZero = computed(() => count.value === 0)

function handleReset() {
  count.value = 0
}
</script>

<template>
  <button type="button" :disabled="isZero" @click="handleReset">重置（{{ count }}）</button>
</template>`,
    },
    tip: {
      title: '注意事项',
      body: '仅支持只读计算函数 computed(() => ...)，不支持可写 computed({ get, set }) 和 reactive()；大型只读对象或列表可使用 shallowRef()。',
    },
  },
  {
    id: 'watch-and-composables',
    heading: 'watch()、watchEffect() 和组合式函数工具',
    badge: '按需轻信号',
    signature: {
      lang: 'ts',
      title: '侦听与工具原语（由安装包及 @vue-static-template/core/reactivity 导出）',
      content: `function watch<T>(
  source: WatchSource<T>,
  cb: WatchCallback<T, T | undefined>,
  options?: WatchOptions,
): WatchStopHandle
function watchEffect(
  fn: (onCleanup: OnCleanup) => void,
  options?: WatchEffectOptions,
): WatchStopHandle
function onWatcherCleanup(cleanupFn: () => void, failSilently?: boolean): void
function nextTick<T = void, R = void>(fn?: () => R | PromiseLike<R>): Promise<Awaited<R>>
function isRef<T = unknown>(value: unknown): value is Ref<T>
function unref<T>(value: MaybeRef<T>): T
function toValue<T>(source: MaybeRefOrGetter<T>): T`,
    },
    paragraphs: [
      '用于编写跨组件复用的 `use*` 组合式函数，或在组件内响应状态变化并执行副作用（如同步 `localStorage`、更新 `document.documentElement.classList` 或发起防抖请求）。',
      "`watch()` 支持单个 `Ref`、`ShallowRef`、`ComputedRef`、getter 函数以及多源数组，支持 `{ immediate, once, deep, flush }` 选项与 `onCleanup` 清理回调，默认通过微任务队列合并同轮连续写入（DOM `effect()` 保持同步更新，确保 0 B 擦除档与信号档一致），回调内部默认不追踪额外依赖。`watchEffect()` 首次同步收集依赖、后续默认按 `flush: 'post'` 微任务批处理（禁止语义不一致的 `flush: 'pre'`，编译期报 `UNSUPPORTED_WATCH_FLUSH`），再次触发或调用返回句柄停止前会先执行 `onCleanup`。`nextTick()` 等待当前待执行的侦听队列清空。",
      "通过 `import { useDark } from '@/composables/useDark'` 导入的本地或别名组合式函数不会在 Node.js 构建期执行。Vite 构建时会跨页去重并输出至 `assets/js/composables/<name>.js`，全站仅共享一份 `assets/js/vendor/reactivity-[hash].js`。无论项目本地组合式函数还是零 VDOM `.vue` 组件库内的 `.ts`/`.js` 组合式函数，都应从 `@vue-static-template/core/reactivity`（或当前框架安装包）导入响应式原语而非 `'vue'`，以确保 Dev（`optimizeDeps`）与 Build 始终共用单份响应式内核实例。",
      '常用能力可直接安装可选官方包 `@vue-static-template/use`：`defineStore`、`useElementEffect`、`useEventListener`、`useResizeObserver`、`useIntersectionObserver`、`useClickOutside`、`useMediaQuery`、`useLocalStorage`、`useSessionStorage`、`useDebounce`、`useThrottle` 和 `useAsyncAction`。它们按需 Tree-shaking，并在销毁或清理时自动回收副作用；完整签名、选项和示例见 API 参考「@vue-static-template/use」。',
    ],
    table: {
      headers: ['原语', '作用', '说明'],
      rows: [
        [
          'watch(source, cb, opts?)',
          '侦听单源、getter 或多源数组变化',
          '支持 immediate、once、deep（boolean | number）、flush（post | sync）和 onCleanup，返回 stop() 句柄',
        ],
        [
          'watchEffect(fn, opts?)',
          '首次同步追踪依赖，后续微任务批处理',
          '支持 flush（post | sync），每次重跑或停止前自动执行上一次 onCleanup 注册的清理函数',
        ],
        [
          'onWatcherCleanup(fn)',
          '在组合式函数内部注册清理函数',
          '须在 watch 或 watchEffect 回调的同步阶段调用，下次触发或停止前执行',
        ],
        [
          'nextTick(fn?)',
          '等待本轮微任务侦听队列执行完成',
          'DOM effect() 保持同步更新，nextTick() 适合等待异步 watch 副作用完成',
        ],
        [
          'isRef、unref 和 toValue',
          '组合式函数参数拆包工具',
          '方便编写接受 MaybeRef 或 MaybeRefOrGetter 参数的通用组合式函数',
        ],
      ],
    },
    code: {
      lang: 'ts',
      title: '示例：配合 useTemplateRef 编写可复用弹窗组合式函数',
      content: `import type { TemplateRef } from 'vite-plugin-vue-static'

export function useDialog(dialogEl: TemplateRef<HTMLDialogElement | null>) {
  const open = () => {
    if (dialogEl.value && !dialogEl.value.open) dialogEl.value.showModal()
  }
  const close = () => dialogEl.value?.close()
  return { open, close }
}`,
    },
  },
  {
    id: 'reactivity-decision',
    heading: '需求 → 唯一优先推荐',
    badge: '选型对照',
    paragraphs: ['遇到响应式或 DOM 副作用需求时，按这张表选择唯一优先推荐的 API：'],
    table: {
      headers: ['需求场景', '唯一优先推荐', '说明'],
      rows: [
        ['根据已有状态产生新值', '`computed`', '纯局部标量保持 0 B 擦除'],
        [
          '明确监听某个状态变化',
          '`watch`',
          '先看能否在事件回调中直接处理；使用 `watch` 会接入共享信号内核',
        ],
        ['自动追踪多个依赖并执行副作用', '`watchEffect`', '清理用 `onCleanup`'],
        ['一次性命令式 DOM 操作（弹窗、聚焦）', '`useTemplateRef`', '内置，保持 0 B 擦除'],
        [
          '挂载/清理第三方 DOM 实例或动态元素副作用',
          '`useElementEffect`',
          '来自 `@vue-static-template/use`；未安装时用 `watchEffect` + `onCleanup`',
        ],
        ['自定义表单组件双向绑定', '`defineModel`', '封装可复用表单控件时引入，接入共享信号内核'],
        [
          '普通业务代码',
          '避免直接使用 `effect`',
          '同步执行、无微任务批处理和清理回调，仅供编译器与底层库使用',
        ],
      ],
    },
  },
  {
    id: 'template-ref-and-id',
    heading: 'useTemplateRef() 和 useId()',
    badge: '编译期专用宏',
    signature: {
      lang: 'ts',
      title: 'DOM 引用和稳定唯一 ID',
      content: `function useTemplateRef<T extends Element = HTMLElement>(key: string): TemplateRef<T | null>
function useId(): string`,
    },
    paragraphs: [
      "`useTemplateRef('name')` 和 `useId()` 均由已安装包导出并在编译期擦除导入。`useTemplateRef('name')` 对应模板中的 `ref=\"name\"` 属性，编译为 `root.querySelector('[data-ref=\"name\"]')`，常用于调用 `<dialog>.showModal()`、`input.focus()` 或挂载第三方浏览器库。",
      '`useId()` 在编译期执行，返回组件实例唯一的确定性 ID 字符串并直接写入静态 HTML，不产生浏览器端运行时代码。动态挂载的子组件及其后代不能调用 `useId()`，否则复制模板时会产生重复 ID。请在父组件用稳定的行标识传入唯一 ID，例如 `<Field :id="row.id" />`。',
    ],
    table: {
      headers: ['原语', '执行阶段', '编译结果', '典型场景'],
      rows: [
        [
          "useTemplateRef('dialog')",
          '浏览器端',
          'root.querySelector(\'[data-ref="dialog"]\')',
          '控制 <dialog>、聚焦输入框和挂载编辑器',
        ],
        [
          'useId()',
          '编译期（0 B JS）',
          '唯一字符串字面量',
          '<label :for>、popovertarget 和 aria-controls',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：结合 useId() 和 useTemplateRef() 控制原生弹窗',
      content: `<script setup lang="ts">
import { useId, useTemplateRef } from 'vite-plugin-vue-static'

const titleId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')

function openDialog() {
  dialogRef.value?.showModal()
}
</script>

<template>
  <button type="button" @click="openDialog">打开弹窗</button>
  <dialog ref="dialog" :aria-labelledby="titleId">
    <h3 :id="titleId">确认操作</h3>
  </dialog>
</template>`,
    },
  },
  {
    id: 'use-page-and-href',
    heading: 'usePage() 和 href()',
    badge: '编译期专用宏',
    signature: {
      lang: 'ts',
      title: '构建期页面上下文与类型安全链接',
      content: `function usePage<
  Frontmatter extends object = Record<string, unknown>,
>(): PageContext<Frontmatter>

interface PageContext<
  Frontmatter extends object = Record<string, unknown>,
> {
  pathname: string
  route: string
  params: Record<string, string>
  rootPrefix: string
  base: string
  site?: string
  url?: string
  meta?: PageMeta
  frontmatter: Frontmatter
  headings: readonly PageHeading[]
}

// @vue-static-template/core 规范名称为 PageHeading，vite-plugin-vue-static 另以 ContentHeading 别名重导出
interface PageHeading {
  depth: number
  text: string
  id: string
}

function href(
  route: HrefRoutePattern,
  params?: Record<string, string | number>,
): string`,
    },
    paragraphs: [
      '`usePage()` 在构建期展开当前页面的完整上下文（包含当前路由、动态参数、`rootPrefix`、插件配置的 `site`/`url`、`meta` 和内容扩展注入的 `frontmatter`），纯静态页面保持 0 B JS。',
      '`href(route, params?)` 结合当前页面 `rootPrefix` 和 `cleanUrls` 自动解析站内链接。静态参数在编译期折叠为 0 B 字符串字面量，动态参数按需注入轻量浏览器辅助函数，并由 `.vue-static/routes.d.ts` 提供路由路径和参数类型检查。',
    ],
    table: {
      headers: ['宏或字段', '类型', '说明'],
      rows: [
        ['page.pathname / route', 'string', '当前页面的实际路径与逻辑路由模式'],
        ['page.params', 'Record<string, string>', '动态批量路由 [param] 的键值映射'],
        ['page.rootPrefix / base', 'string', '相对根目录前缀与 Vite base 配置'],
        ['page.site / url', 'string | undefined', '插件配置 site 时自动计算的绝对规范 URL'],
        ['page.frontmatter', 'Frontmatter', '由内容扩展（如 Markdown）注入的 Frontmatter 数据'],
        [
          'page.headings',
          'readonly PageHeading[]',
          '当前 Markdown 页的标题列表（depth、text 和 id；vite-plugin-vue-static 以 ContentHeading 别名重导出），无标题或非内容页为 []，可在 layout.vue 构建期渲染文章目录',
        ],
        [
          'href(route, params?)',
          'string',
          '按 rootPrefix 与 cleanUrls 解析目标链接，静态参数 0 B 折叠',
        ],
      ],
    },
    tip: {
      title: '用 headings 渲染文章目录',
      body: 'page.headings 在 layout.vue 中同样可用：const toc = page.headings.filter((h) => h.depth <= 3)，再用 v-for 渲染锚点链接，整段目录在构建期展开，页面保持 0 B JS。完整写法见 Recipes「博客目录、上一篇/下一篇与分页」。',
    },
    code: {
      lang: 'vue',
      title: '示例：在布局或页面中使用 usePage() 和 href()',
      content: `<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage<{ title?: string }>()
</script>

<template>
  <header>
    <a :href="href('/')">首页</a>
    <span>{{ page.frontmatter.title ?? page.pathname }}</span>
  </header>
</template>`,
    },
  },
  {
    id: 'define-async-component',
    heading: 'defineAsyncComponent() 和 hydrateOn*()',
    badge: '编译期专用宏',
    signature: {
      lang: 'ts',
      title: '延迟激活交互组件',
      content: `function defineAsyncComponent(options: {
  loader: () => Promise<Component>
  hydrate: HydrationStrategy
}): Component
function hydrateOnVisible(options?: { rootMargin?: string; threshold?: number | number[] }): HydrationStrategy
function hydrateOnIdle(maxTimeout?: number): HydrationStrategy
function hydrateOnInteraction(events: string | readonly string[]): HydrationStrategy
function hydrateOnMediaQuery(query: string): HydrationStrategy`,
    },
    paragraphs: [
      '适合评论区、图表等首屏外的交互组件。组件 HTML 仍在构建期完整输出，JS 单独拆包，等元素进入视口、浏览器空闲、用户首次交互或媒体查询匹配时才下载并激活。纯静态组件不会产出激活代码。',
      '`hydrate` 必填，`loader` 只接受静态路径的 `import()`。动态路径以及 `loadingComponent`、`errorComponent`、`delay`、`timeout` 和 `suspensible` 会触发 `INVALID_ASYNC_COMPONENT`；动态 `v-if` 和 `v-for` 内暂不支持异步组件。',
    ],
    bullets: [
      '**延迟激活推荐顺序**：1. 默认直接导入组件 → 2. 非首屏大型组件优先 `hydrateOnVisible` → 3. 非关键交互考虑 `hydrateOnIdle` → 4. 条件视口/设备使用 `hydrateOnMediaQuery` → 5. 明确理解首次交互限制后再用 `hydrateOnInteraction`。',
      '**`hydrateOnInteraction` 与激活可靠性**：推荐优先使用 `[\'pointerenter\', \'focusin\']` 提前预热；加载期间的触发事件和父级传入的 props 更新都会暂存并在激活后按顺序重放，可重试加载失败最多重试 3 次（多根与 `display: contents` 容器自动向下收集真实目标元素）。应避免直接依赖 `<input type="file">`、剪贴板、`target="_blank"` 弹窗等依赖原生 `isTrusted` / 用户激活的动作。',
    ],
    code: {
      lang: 'vue',
      title: '示例：图表进入视口前 150 px 开始加载',
      content: `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnVisible } from 'vite-plugin-vue-static'

const SalesChart = defineAsyncComponent({
  loader: () => import('../components/SalesChart.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '150px' }),
})
</script>

<template>
  <SalesChart />
</template>`,
    },
  },
  {
    id: 'layout-injected-props',
    heading: 'layout.vue 自动注入的静态 Props',
    badge: '布局内置',
    signature: {
      lang: 'ts',
      title: 'layout.vue 内置静态 Props',
      content: `interface LayoutInjectedProps {
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}`,
    },
    paragraphs: [
      '每个 `layout.vue` 均可通过 `defineProps` 声明以下 3 个只读静态 props。它们用于在构建期零 JS 渲染导航激活态和当前页标题，并适配任意目录深度和 `cleanUrls` 的相对根链接。',
    ],
    table: {
      headers: ['Prop 名称', '示例值', '说明'],
      rows: [
        ['currentPath', "'/docs/syntax'", '当前页面的标准化路由路径（用于高亮导航激活态）'],
        [
          'pageTitle',
          "'模板、插槽和静态语法 · Vue Static Template'",
          '来自 definePageMeta 或 .paths.ts metaOverride 的页面标题',
        ],
        [
          'rootPrefix',
          "'./'、'../' 或 '/Vue-static-template/'",
          '到站点根目录的精确相对前缀或显式 Vite base',
        ],
      ],
    },
    code: {
      lang: 'vue',
      title: '示例：在 src/pages/layout.vue 中使用内置 Props',
      content: `<script setup lang="ts">
const { currentPath = '/', pageTitle = '', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const homeHref = \`\${rootPrefix}index.html\`
const isDocs = currentPath.startsWith('/docs/')
</script>

<template>
  <header :data-page-title="pageTitle">
    <a :href="homeHref">首页</a>
    <span v-if="isDocs">文档模式</span>
  </header>
  <slot />
</template>`,
    },
  },
]
