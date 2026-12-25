import type { DocEntry } from '../../doc-types.js'

export const apiOverviewDoc: DocEntry = {
  slug: 'overview',
  group: '日常开发核心',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'API 分层总览',
  summary:
    '全部公开 API 收敛为三层：日常开发核心 12 个、进阶按需，以及组件库、底层原语与框架扩展。先掌握第一层，其余遇到再查；附需求选型对照表、五级渐进 JS 产出阶梯与新增 API 四道门槛。',
  sections: [
    {
      id: 'api-tiers',
      heading: '三层心智模型与冻结边界',
      badge: '先读这一页',
      paragraphs: [
        '这个框架刻意保持 API 小而稳：同一件事只推荐一种写法，能在构建期完成的事不留给浏览器。按使用频率把公开接口收敛为三层，写业务页面只需要第一层。',
        '**API 面控制**：核心与插件不再轻易新增符号，新便捷能力优先沉淀为 Recipe 或独立按需扩展包 `@vue-static-template/use`。',
      ],
      table: {
        headers: ['层级', '包含的 API', '什么时候用'],
        rows: [
          [
            '**第一层：日常开发核心（12 个）**',
            'SFC 编写核心（`ref`、`computed`、`defineProps`、`defineEmits`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`）+ 站点与内容入口（`vueStatic()`、`definePaths`、`markdown()`、`getPages`）',
            '写页面、布局、组件和博客时的全部常规需求',
          ],
          [
            '**第二层：进阶按需**',
            '业务按需响应式与组件能力（`shallowRef`、`watch`、`watchEffect`、`nextTick`、`useId`、`defineSlots`、`defineModel`、`defineAsyncComponent`、`hydrateOnVisible` 及其余 `hydrateOn*`）、独立扩展包 `@vue-static-template/use`、`markdown({ validateFrontmatter, highlight, components, containers, cache })`、插件治理选项（`files`、`site`、`metaDefaults`、`hash`、`cleanUrls`、`navigation`、`imageDimensions`、`timings`、`devtools`、`strictProps`、`strictStatic`、`reportStatic`、`diagnostics`）、TypeScript 7.1 Content Mapper（`tsc --noEmit --runExternalCode`）及 `vue-static check [--full] [-w|--watch] [--timings]` 与 `inspect [--verbose] [--timings]` CLI',
            '遇到具体需求或需要治理站点质量时查阅',
          ],
          [
            '**第三层：组件库、底层原语与框架扩展**',
            '响应式底层/组件库作者原语（`effect`、`onWatcherCleanup`、`isRef`、`unref`、`toValue`）+ 编程式编译与扩展 API（`@vue-static-template/node`、`@vue-static-template/core`、`CompilerRuntime`、`ContentExtension`、`vite-plugin-vue-static/tools` 的 `checkSite()` / `inspectSite()`）',
            '编写组件库、邮件模板、报表、自定义流水线和内容扩展',
          ],
        ],
      },
      tip: {
        title: '不确定用哪个时',
        body: '从第一层里选。如果第一层没有，大概率意味着框架有意不提供：先看「需求 → 唯一优先推荐」和「长期非目标」，再决定是否改用原生 Web 能力或独立模块。',
      },
    },
    {
      id: 'api-decision-table',
      heading: '需求 → 唯一优先推荐',
      paragraphs: [
        '面对常见响应式和 DOM 需求时，直接按下面这张表选择唯一优先推荐的写法，避免在相似原语之间摇摆：',
      ],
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
            '跨组件 / 跨页持久化共享状态',
            '`defineStore` / `useLocalStorage`',
            '来自 `@vue-static-template/use`；支持同页实时同步、默认持久化与 `htmlAttrs` 首屏防闪烁',
          ],
          [
            '普通业务代码',
            '避免直接使用 `effect`',
            '同步执行、无微任务批处理和清理回调，仅供编译器与底层库使用',
          ],
        ],
      },
    },
    {
      id: 'js-output-ladder',
      heading: '五级渐进 JS 产出阶梯',
      paragraphs: ['框架按组件实际用到的交互能力逐级按需输出 JS，不向简单页面征收额外运行时成本：'],
      table: {
        headers: ['层级', '组件形态', 'JS 产出与边界'],
        rows: [
          ['1', '纯静态组件', '0 B 页面交互 JS'],
          ['2', '简单局部标量交互（如计数器）', '原生 DOM 更新，0 B 擦除响应式运行时'],
          [
            '3',
            '深层响应式对象 / 集合 / 侦听 / 组合式函数',
            '按需引入单份共享信号内核（`gzip` 约 3.7 KB）',
          ],
          [
            '4',
            '动态 `v-if`/`v-for` 内单根有状态子组件',
            '按需生成挂载、更新与销毁逻辑（多根有状态子组件与 `<component :is>` 仍受编译期拦截）',
          ],
          ['5', '大型非首屏组件', '按用户声明的策略延迟激活'],
        ],
      },
    },
    {
      id: 'api-four-gates',
      heading: '新增公共 API 的四道门槛',
      paragraphs: [
        '为了让 API 面长期保持精简，任何新增公共 API 都要同时回答下面四个问题，缺一不可：',
      ],
      steps: [
        {
          title: '门槛 1：不新增 API 能不能解决？',
          description:
            '现有宏、原生 HTML/CSS/JS 或一个普通 `.ts` 模块能否达成同样效果。能，就写成 Recipe 而不是 API。',
        },
        {
          title: '门槛 2：是否属于构建期并能被编译器证明？',
          description:
            '行为必须能在编译期或 `vue-static check` 阶段确定，且擦除档与信号档行为一致；需要浏览器运行时兜底的，不收。',
        },
        {
          title: '门槛 3：是否只有一种写法？',
          description: '新增能力不能与既有写法形成「两种都对」，也不引入别名或兼容分支。',
        },
        {
          title: '门槛 4：失败时是否有明确诊断？',
          description:
            '误用必须产出带错误码、代码片段和修复建议的诊断，并能被 `checkSfc()` 与 `vue-static check` 复用。',
        },
      ],
    },
    {
      id: 'api-non-goals',
      heading: '长期非目标 API',
      paragraphs: [
        '下列 API 不会在这个框架中提供。每一项都有明确理由和推荐替代方案，遇到时直接走替代路径即可。',
      ],
      table: {
        headers: ['不提供的 API', '理由', '推荐替代'],
        rows: [
          [
            '`reactive`、`toRefs`',
            '深层 `Proxy` 解构易丢失响应性；`ref` 已覆盖全部场景',
            '`ref()` 持有对象，直接 `.value.xxx`',
          ],
          [
            '内置 SPA 全局内存状态库（如 Pinia / Vuex）',
            '多页站点页面间不共享内存状态，核心编译器不绑定状态管理运行时',
            "按需使用 `@vue-static-template/use` 的 `defineStore()`（按需 `persist: 'local' | 'session'`）或 `useLocalStorage()` / URL 参数",
          ],
          [
            '`useRouter`、`RouterLink`',
            '没有客户端路由；每个页面都是真实 HTML',
            '原生 `<a :href="href(...)">`',
          ],
          [
            '`useFetch`、`useAsyncData`',
            '运行时数据层会引入水合与缓存语义',
            '构建期 `src/data/*.ts` 顶层 `await`，或浏览器 `fetch()`',
          ],
          ['`defineStaticData`', '`.ts` 数据模块已经是构建期数据', '普通 `src/data/*.ts` 模块'],
          [
            '`useHead`',
            '头部标签由 `definePageMeta` 在构建期写入',
            '`definePageMeta({ title, meta, links })`',
          ],
          [
            '`KeepAlive`、`Teleport`、`Suspense`',
            '依赖 VDOM 与运行时组件树',
            '原生 `<dialog>`、`popover`、`<details>`',
          ],
          [
            '`provide` / `inject`、完整生命周期',
            '隐式跨层依赖与运行时钩子无法在构建期证明',
            '显式 props 加事件，顶层脚本即页面加载时执行',
          ],
          [
            '内置 HTTP 客户端、状态库和 i18n',
            '属于应用层选型，不应绑定进编译器',
            '按需引入独立 npm 包，由 Rolldown 拆到 `vendor/`',
          ],
        ],
      },
    },
  ],
}
