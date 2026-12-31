import type { ApiPageDoc } from '../types.js'

export const reactivityUtilitiesApiPage: ApiPageDoc = {
  slug: 'reactivity-utilities',
  group: '响应式 API',
  title: '响应式：工具与进阶',
  summary:
    '用于性能调优、编写通用组合式函数与零 VDOM 组件库的浅层引用、参数拆包工具、底层同步 effect，以及多包导入来源与 client.d.ts 约定。',
  importHint:
    "import { shallowRef, isRef, unref, toValue, effect } from '@vue-static-template/core/reactivity'",
  items: [
    {
      id: 'shallow-ref',
      name: 'shallowRef<T>(value?)',
      badge: '信号内核',
      summary: '创建只追踪 `.value` 顶层引用替换、不对内部属性做深层 `Proxy` 包装的浅层引用。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function shallowRef<T>(value: T): ShallowRef<T>
function shallowRef<T = undefined>(): ShallowRef<T | undefined>

interface ShallowRef<T> {
  value: T
}`,
      },
      details: [
        '适合存放大型不可变列表、第三方 DOM/图表实例或无需深度追踪的对象，避免递归代理开销。',
        '修改内部属性不会触发更新，必须整体替换 `.value`（如 `list.value = [...list.value, next]`）。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '整体替换大型只读列表',
          content: `import { shallowRef } from 'vite-plugin-vue-static'

const items = shallowRef<string[]>([])

function setItems(next: string[]) {
  items.value = next
}`,
        },
      ],
      seeAlso: [{ label: 'ref()', path: 'framework/api/reactivity-core.html#ref' }],
    },
    {
      id: 'is-ref',
      name: 'isRef(value)',
      badge: '组合式工具',
      summary: '判断一个值是否为 `Ref`（包含 `ref`、`shallowRef` 和 `computed` 返回的对象）。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function isRef<T = unknown>(value: unknown): value is Ref<T>`,
      },
      details: [
        '提供 TypeScript 类型守卫，常用于编写同时接受普通值与响应式引用的通用工具或组合式函数。',
      ],
    },
    {
      id: 'unref',
      name: 'unref(value)',
      badge: '组合式工具',
      summary: '如果参数是 `Ref` 则返回其内部 `.value`，否则直接返回参数本身。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type MaybeRef<T = unknown> = T | Ref<T> | ShallowRef<T> | ComputedRef<T>

function unref<T>(value: MaybeRef<T>): T`,
      },
      details: ['等价于 `isRef(val) ? val.value : val`，适合简化组合式函数内部的取值逻辑。'],
    },
    {
      id: 'to-value',
      name: 'toValue(source)',
      badge: '组合式工具',
      summary: '将普通值、`Ref` 或 getter 函数统一规范化为当前值。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `type MaybeRefOrGetter<T = unknown> = MaybeRef<T> | (() => T)

function toValue<T>(source: MaybeRefOrGetter<T>): T`,
      },
      details: [
        '比 `unref()` 额外支持 getter 函数（`() => expr`），是编写灵活 `useXxx()` 组合式函数参数的首选拆包工具。',
      ],
      examples: [
        {
          lang: 'ts',
          title: '编写接受值、Ref 或 getter 的组合式函数',
          content: `import { toValue, watchEffect, type MaybeRefOrGetter } from '@vue-static-template/core/reactivity'

export function usePageTitle(title: MaybeRefOrGetter<string>) {
  watchEffect(() => {
    document.title = toValue(title)
  })
}`,
        },
      ],
      seeAlso: [{ label: '外部 · Hooks · @vue-static-template/use', path: 'hooks/overview.html' }],
    },
    {
      id: 'effect',
      name: 'effect(fn)',
      badge: '底层原语',
      summary: '注册一个同步执行的底层响应式副作用并返回清理函数，仅供编译器产物与底层库使用。',
      signature: {
        lang: 'ts',
        title: '类型签名',
        content: `function effect(fn: () => void): () => void`,
      },
      details: [
        '依赖变更时同步立即重跑，没有微任务批处理，也没有 `onCleanup` 参数。',
        '普通业务代码请使用 `watch()` 或 `watchEffect()`，不要直接调用 `effect()`。',
      ],
      seeAlso: [
        { label: 'watchEffect()', path: 'framework/api/reactivity-core.html#watch-effect' },
      ],
    },
    {
      id: 'imports-and-client-types',
      name: '导入来源与 client.d.ts',
      badge: 'TypeScript',
      summary: '按所在文件类型选择规范的导入来源，并通过三斜线引用补齐全局宏与静态资源模块类型。',
      signature: {
        lang: 'ts',
        title: 'src/env.d.ts',
        content: `/// <reference types="vite-plugin-vue-static/client" />
// 脱离 Vite 使用 Node 编程式编译或纯内核时，改为对应包的 ./client：
// /// <reference types="@vue-static-template/node/client" />
// /// <reference types="@vue-static-template/core/client" />`,
      },
      details: [
        "项目不劫持 `'vue'` 包：`.vue` 内从 `'vue'` 导入运行时符号会触发 `UNSUPPORTED_VUE_IMPORT`（纯 `import type` 仍允许）。",
        '编译期专用宏（`useId`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`、`defineAsyncComponent` 和 `hydrateOn*`）禁止在外部 `.ts`/`.js` 做运行时导入（由编译期与 `vite-plugin-vue-static/oxlint` 拦截）。',
        '返回 `ref`/`computed` 的浏览器组合式函数须遵循 `useXxx`（`/^use[A-Z]/`）命名规范；偏好省略导入的团队可按需配合 `unplugin-auto-import`。',
      ],
      tables: [
        {
          headers: ['所在场景', '规范导入来源', '说明'],
          rows: [
            ['站点 `.vue` 文件', "`'vite-plugin-vue-static'`", '统一导入响应式原语与编译期宏'],
            [
              '独立组件库 / 外部 `.ts` 组合式函数',
              "`'@vue-static-template/core/reactivity'`",
              '确保 Dev 与 Build 共用单份响应式内核实例',
            ],
            [
              'Node.js 编程式编译（无 Vite）',
              "`'@vue-static-template/node'`",
              '用于邮件、报表或自定义流水线中的 `.vue`',
            ],
          ],
        },
      ],
      tip: {
        title: '零自定义 Oxlint 全局变量',
        body: '采用默认显式导入时，`.oxlintrc.json` 只需开启 `env.browser`，无需额外声明全局变量；如使用 `viteStatic({ writeRoutesDts: true })`（默认），生成的 `.vue-static/routes.d.ts` 已自动注入 `vite-plugin-vue-static/client` 引用。',
      },
      seeAlso: [
        { label: '指南 · TypeScript 7.1 类型检查', path: 'framework/docs/typescript.html' },
        { label: '指南 · Oxlint 外部宏检查', path: 'framework/docs/oxlint.html' },
      ],
    },
  ],
}
