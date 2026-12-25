import type { DocEntry } from '../../doc-types.js'
import { useDomSections } from './dom.js'
import { useStateAndAsyncSections } from './state-and-async.js'
import { useStoreSections } from './store.js'

export const useApiDoc: DocEntry = {
  slug: 'use',
  group: '进阶按需',
  badgeClass:
    'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  title: '@vue-static-template/use',
  summary:
    '面向 Vue Static Template 的按需浏览器与响应式组合式函数包。直接基于 @vue-static-template/core/reactivity 构建，零 vue 运行时依赖，sideEffects: false 支持完整 Tree-shaking，并在 SSR/SSG 环境中安全降级。',
  sections: [
    {
      id: 'use-overview',
      heading: '安装与共享约定',
      badge: '可选扩展包',
      signature: {
        lang: 'ts',
        title: '@vue-static-template/use 共享基础类型',
        content: `export interface ReadonlyRef<T = unknown> {
  readonly value: T
}

export type MaybeRefOrGetter<T = unknown> = T | ReadonlyRef<T> | (() => T)`,
      },
      paragraphs: [
        '通过 `pnpm add @vue-static-template/use` 安装。本包直接依赖 `@vue-static-template/core` 的 `./reactivity` 子入口，不依赖 `vue`，且声明了 `sideEffects: false`，未导入的函数会在 Vite 构建时完整 Tree-shaking 移除。',
        '所有浏览器相关函数在缺少 `window`、`document`、Web Storage、`matchMedia` 或原生 Observer API 的构建期与 SSR 环境中均安全降级，不会抛错。所有带副作用的组合式函数均在侦听器清理时自动回收；除 `useElementEffect` 外，其余组合式函数同时接入作用域销毁回调 `_onScopeDispose`；`defineStore()` 则在独立分离作用域内运行，通过 `$dispose()` 显式销毁。',
        '需要接收元素引用的函数会同时识别 `Ref`、`useTemplateRef()` 的纯 `{ value }` 引用盒和 getter 函数；接收普通值的函数通过 `isRef()` 和 getter 解析 `MaybeRefOrGetter<T>`。',
      ],
      table: {
        headers: ['分类', '导出函数', '说明'],
        rows: [
          [
            'DOM 与事件',
            'useElementEffect、useEventListener、useResizeObserver、useIntersectionObserver、useClickOutside 和 useMediaQuery',
            '元素副作用、事件监听、尺寸和视口观察、外部点击与媒体查询',
          ],
          [
            '共享 Store',
            'defineStore',
            '同页单例共享状态，按需开启 local/session 跨页持久化、微任务批写入与 htmlAttrs 首屏防闪烁',
          ],
          [
            '持久化状态',
            'useLocalStorage 和 useSessionStorage',
            'SSR/SSG 安全的 Web Storage 双向同步 Ref，支持同页多组件实时同步、跨标签页同步和自定义序列化器',
          ],
          [
            '时序控制',
            'useDebounce 和 useThrottle',
            '基于 MaybeRefOrGetter 的防抖和节流 ComputedRef，附带 .stop()',
          ],
          ['异步操作', 'useAsyncAction', '首参注入 { signal } 的竞态保护与自动中止异步请求封装'],
        ],
      },
      code: {
        lang: 'bash',
        title: '安装 @vue-static-template/use',
        content: 'pnpm add @vue-static-template/use',
      },
    },
    ...useDomSections,
    ...useStoreSections,
    ...useStateAndAsyncSections,
  ],
}
