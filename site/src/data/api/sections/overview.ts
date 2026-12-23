import type { DocEntry } from '../../doc-types.js'

export const apiOverviewDoc: DocEntry = {
  slug: 'overview',
  group: '日常开发核心',
  badgeClass:
    'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  title: 'API 分层总览',
  summary:
    '全部公开 API 分为三层：日常开发核心 12 个、进阶按需和编程式与扩展 API。先掌握第一层，其余遇到再查；新增公共 API 前还须通过四道门槛。',
  sections: [
    {
      id: 'api-tiers',
      heading: '三层心智模型',
      badge: '先读这一页',
      paragraphs: [
        '这个框架刻意保持 API 小而稳：同一件事只推荐一种写法，能在构建期完成的事不留给浏览器。按使用频率把公开接口分成三层，写业务页面只需要第一层。',
      ],
      table: {
        headers: ['层级', '包含的 API', '什么时候用'],
        rows: [
          [
            '**日常开发核心（12 个）**',
            '`ref`、`computed`、`defineProps`、`defineEmits`、`useTemplateRef`、`usePage`、`href`、`definePageMeta`、`definePaths`、`getPages`、`vueStatic()`、`markdown()`',
            '写页面、布局、组件和博客时的全部常规需求',
          ],
          [
            '**进阶按需**',
            '`shallowRef`、`watch`、`watchEffect`、`onWatcherCleanup`、`effect`、`nextTick`、`isRef`、`unref`、`toValue`、`useId`、`defineSlots`、`defineModel`、`defineAsyncComponent`、`hydrateOn*`、`@vue-static-template/use`；插件选项 `files`、`site`、`metaDefaults`、`hash`、`cleanUrls`、`navigation`、`strictProps`、`strictStatic`、`reportStatic`、`diagnostics`；`markdown({ validateFrontmatter, highlight, components, containers })`；`vue-static check`、`typecheck` 和 `inspect`',
            '遇到具体需求或需要治理站点质量时查阅',
          ],
          [
            '**编程式与扩展 API**',
            '`@vue-static-template/node` 的 `compileFile`、`compileSource`、`createCompiler`；`@vue-static-template/core` 的 `compileSfc`、`compilePage`、`checkSfc`、`CompilerRuntime`；`ContentExtension`；`checkSite()`、`inspectSite()`',
            '邮件模板、报表、自定义流水线、浏览器内编译和编写内容扩展',
          ],
        ],
      },
      tip: {
        title: '不确定用哪个时',
        body: '从第一层里选。如果第一层没有，大概率意味着框架有意不提供：先看下一节的「长期非目标」，再决定是否改用原生 Web 能力或独立模块。',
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
            '`defineStore`（状态管理）',
            '多页站点页面间不共享内存状态',
            '`localStorage` 或 URL 参数，或封装 `useXxx()` 组合式函数',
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
