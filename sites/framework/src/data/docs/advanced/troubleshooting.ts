import type { DocEntry } from '../../doc-types'

export const troubleshootingDoc: DocEntry = {
  slug: 'troubleshooting',
  group: '排错与限制',
  title: '编译限制和报错速查',
  navTitle: '编译限制与报错',
  summary:
    '集中查阅被编译器拦截的 Vue 语法、资源导入限制、错误码、构建体检告警及长期非目标 API 替代方案。',
  sections: [
    {
      id: 'compile-error-format',
      heading: '诊断信息格式',
      paragraphs: [
        '遇到不支持的语法或资源导入时，编译器立即抛出 `VueStaticCompileError`，附带错误码（`code`）、文件路径、行列号、代码框（`frame`）与修复建议（`hint`）。',
        '开发期会弹出结构化错误遮罩层；命令行持续校验运行 `vue-static check --watch`（支持 `--format json` 供 CI 与 AI 消费）。',
      ],
    },
    {
      id: 'script-and-style-errors',
      heading: '脚本与样式拦截',
      paragraphs: ['脚本块统一使用 `<script setup lang="ts">`，样式仅允许现代原生 CSS：'],
      table: {
        headers: ['被拦截的写法或 API', '错误码', '规范替代做法'],
        rows: [
          [
            '`<script>`、`<script setup>` 和 `<script lang="ts">`',
            '`REQUIRE_SCRIPT_SETUP_TS`',
            '统一写成 `<script setup lang="ts">`（纯静态组件可省略）',
          ],
          [
            '`export default { data(), methods }`',
            '`NO_OPTIONS_API`',
            '在 `<script setup lang="ts">` 顶层编写',
          ],
          ['`lang="jsx"`、`lang="tsx"` 和 JSX 节点', '`NO_JSX`', '模板结构写回 `<template>`'],
          [
            '`<script setup>` 内顶层 `await`',
            '`NO_TOP_LEVEL_AWAIT`',
            '异步数据移至 `.ts` 数据模块或 `.paths.ts`',
          ],
          [
            '`<style lang="scss/less">` 与 `<style module>`',
            '`NO_STYLE_PREPROCESSOR` / `NO_STYLE_MODULE`',
            '改用现代原生 CSS 和 `<style scoped>`',
          ],
          [
            '`import styles from "./a.css"` 或 `*.module.css`',
            '`UNSUPPORTED_CSS_IMPORT`',
            '共享 CSS 用副作用导入 `import "@/styles/a.css"`；纯文本用 `?raw`',
          ],
        ],
      },
    },
    {
      id: 'template-and-component-errors',
      heading: '模板与组件拦截',
      paragraphs: ['模板指令采用单一简写形式，不支持依赖虚拟 DOM 的内置运行时组件：'],
      table: {
        headers: ['被拦截的写法或 API', '错误码', '规范替代做法'],
        rows: [
          [
            '`v-bind:`、`v-on:`、`v-slot:`、`v-text`、`v-once`、`v-memo`',
            '`NO_V_*` 系列错误码',
            '统一使用 `:attr`、`@event`、`#slot` 与 `{{ expr }}` 简写',
          ],
          [
            '动态指令参数 `:[attr]`、`@[evt]`、`#[name]`',
            '`NO_DYNAMIC_DIRECTIVE_ARG`',
            '改用固定参数名或 `v-bind="obj"`',
          ],
          [
            '响应式的 `<slot :name="refVar">`',
            '`NO_DYNAMIC_SLOT_NAME`',
            '仅支持静态表达式；运行时切换改用 `v-if` / `v-show`',
          ],
          [
            '`@click="count++"`、`@click="() => ..."`',
            '`NO_INLINE_EVENT_ASSIGNMENT` / `NO_ANONYMOUS_EVENT_HANDLER`',
            '抽成具名函数 `@click="inc"` 或 `@click="select(id)"`',
          ],
          [
            '动态 `v-if` / `v-for` 内用 `defineAsyncComponent`、多根有状态子组件、复杂动态插槽或 `useId()`',
            '`NO_COMPONENT_IN_DYNAMIC_BLOCK`',
            '保留单个根元素，异步组件移出动态块，ID 经 props 传入',
          ],
          ['`<component :is>`', '`NO_DYNAMIC_COMPONENT`', '改用 `v-if` / `v-else-if` 显式分支'],
          [
            '`<Teleport>`、`<Transition>`、`<KeepAlive>`',
            '`NO_BUILTIN_COMPONENT`',
            '改用 `<dialog>`/`popover`、CSS transition、`v-show`',
          ],
        ],
      },
    },
    {
      id: 'reactivity-and-macro-errors',
      heading: '响应式与宏拦截',
      paragraphs: ['响应式原语须从当前框架包显式导入，宏声明遵循 Vue 3.5 类型语法：'],
      table: {
        headers: ['被拦截的写法或 API', '错误码', '规范替代做法'],
        rows: [
          [
            '`withDefaults()` 与运行时 `defineProps([...])`',
            '`NO_WITH_DEFAULTS` / `INVALID_DEFINE_PROPS`',
            '改用 Vue 3.5 类型声明加解构默认值',
          ],
          [
            "`.vue` 内从 `'vue'` 导入运行时符号",
            '`UNSUPPORTED_VUE_IMPORT`',
            '改从框架包或 `@vue-static-template/core/reactivity` 导入（允许纯 `import type`）',
          ],
          [
            '`reactive`、`toRefs`、`provide`、`inject`',
            '`BANNED_VUE_API`',
            '改用 `ref()`、`shallowRef()`、`computed()`、`watch()` 和显式 props',
          ],
          [
            '`onMounted`、`onUnmounted` 等生命周期钩子',
            '`NO_LIFECYCLE_HOOK`',
            '初始化逻辑直接写在 `<script setup lang="ts">` 顶层',
          ],
          [
            '非法 `v-model` 或不支持的修饰符',
            '`INVALID_V_MODEL` / `UNSUPPORTED_V_MODEL_MODIFIER` / `UNSUPPORTED_COMPONENT_V_MODEL`',
            '绑定可写 `ref`；原生仅支持 `.trim`/`.number`/`.lazy`，组件仅支持 `.trim`/`.number`',
          ],
          [
            '`watch` / `watchEffect` 使用 `flush: "pre"`',
            '`UNSUPPORTED_WATCH_FLUSH`',
            "仅支持 `flush: 'post'`（默认）或 `flush: 'sync'`",
          ],
        ],
      },
    },
    {
      id: 'asset-and-routing-errors',
      heading: '资源导入与路由拦截',
      paragraphs: ['构建期模块导入、Frontmatter 解析与路由注册相关的常见拦截：'],
      table: {
        headers: ['被拦截的写法或 API', '错误码', '规范替代做法'],
        rows: [
          [
            '`.vue` 内直接写 `?worker`、`.wasm?init` 或 `virtual:*`',
            '`UNSUPPORTED_VITE_IMPORT`',
            '移入独立 `.ts` 工具模块交由 Vite 8 打包',
          ],
          [
            '静态资源或 `?raw`/`?url`/`?inline` 命名导入',
            '`UNSUPPORTED_ASSET_NAMED_IMPORT`',
            '改为默认导入，如 `import hero from "@/assets/hero.png"`',
          ],
          [
            'Frontmatter YAML 语法错误或非对象根节点',
            '`INVALID_FRONTMATTER`',
            '修正顶部 `---` 块内的 YAML，确保顶层为对象',
          ],
          ['同一路由下 `.md` 与 `.vue` 冲突', '`ROUTE_CONFLICT`', '保留唯一源文件或调整路由路径'],
          [
            '未在 `vite.config.*` 注册 `vueStatic()`',
            '`MISSING_VUE_STATIC_PLUGIN`',
            '在 `plugins` 中注册 `vueStatic()` 后重试',
          ],
          [
            '`diagnostics.rules` 含未知规则码',
            '`UNKNOWN_DIAGNOSTIC_RULE`',
            '修正拼写，或在 `ContentExtension.diagnosticCodes` 中显式声明',
          ],
        ],
      },
    },
    {
      id: 'build-warnings',
      heading: '构建末段告警',
      paragraphs: [
        '构建期包（`marked`、`shiki`）与浏览器工具混写会触发 `BARE_SIDE_EFFECT_VENDOR`，拆分至独立 `.ts` 文件即可消除。',
        '内联数据超过 16 KB 建议迁至静态 JSON 按需 `fetch()`；图片超过 500 KB 触发 `LARGE_IMAGE_ASSET`。',
        '页面入口、本地工具闭包或单组件脚本超过 48 KB 触发 `LARGE_PAGE_SCRIPT`（`largePageScriptThreshold` 可调）。所有告警级别均可在 [diagnostics.rules](../api/diagnostics-and-cli.html#diagnostics-rules) 中调整。',
      ],
    },
    {
      id: 'api-non-goals',
      heading: '长期非目标 API 与替代',
      paragraphs: ['以下 API 不在核心框架中提供，遇到对应需求时直接选用右列替代：'],
      table: {
        headers: ['不提供的 API', '原因', '推荐替代'],
        rows: [
          [
            '`reactive` / `toRefs`',
            '解构易丢响应性，`ref` 已覆盖全部场景',
            '`ref()` 读写 `.value.xxx`',
          ],
          [
            '内置 SPA 状态库',
            '多页站页面间不共享内存',
            '按需使用 `@vue-static-template/use` 的 `defineStore()`',
          ],
          [
            '`useRouter` / `RouterLink`',
            '无客户端路由，每页为真实 HTML',
            '`<a :href="href(...)">`',
          ],
          [
            '`useFetch` / `useAsyncData`',
            '避免运行时水合缓存层',
            '构建期顶层 `await`，或浏览器 `fetch()` / `useAsyncAction()`',
          ],
          ['`defineStaticData`', '`.ts` 模块本身即为构建期数据', '普通 `src/data/*.ts` 模块'],
          ['`useHead`', '头部标签构建期静态写入', '`definePageMeta({ title, meta, links })`'],
          [
            '`KeepAlive` / `Teleport` / `Suspense`',
            '依赖 VDOM 组件树',
            '原生 `<dialog>`、`popover` 和 `<details>`',
          ],
          [
            '`provide` / 生命周期钩子',
            '隐式依赖难以在构建期证明',
            '显式 props/emit；顶层脚本即加载执行',
          ],
        ],
      },
    },
  ],
}
