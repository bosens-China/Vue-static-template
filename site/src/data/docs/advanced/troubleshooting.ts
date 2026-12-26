import type { DocEntry } from '../../doc-types'

export const troubleshootingDoc: DocEntry = {
  slug: 'troubleshooting',
  group: '架构与进阶',
  badgeClass:
    'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  title: '编译限制和报错速查',
  summary:
    '集中查阅全部被编译器拦截的 Vue 语法、资源导入限制、英文错误码和对应的静态替代方案，快速定位构建报错。',
  sections: [
    {
      id: 'compile-error-format',
      heading: '如何读懂编译诊断信息',
      paragraphs: [
        '遇到不支持的语法、宏写法或资源导入时，编译器会在解析阶段立即中止，并抛出 `VueStaticCompileError`。每条报错都附带机器可读的错误码（`code`）、文件路径、精确行列号以及英文修复建议，不会静默产出错误代码。',
        '开发服务器中触发报错后，浏览器会弹出结构化 `checkSfc()` 错误遮罩层（含错误码、`frame`、`hint` 和精确行列号），终端同步高亮出错位置；需要持续在命令行做后台校验时，可运行 `vue-static check --watch`（或 `-w`）。在 Node.js 或浏览器内核调用时，可直接捕获 `err instanceof VueStaticCompileError` 读取 `err.diagnostic`。',
      ],
    },
    {
      id: 'unsupported-syntax',
      heading: '不支持语法和常见错误码速查表',
      paragraphs: ['按报错类别对照下表即可找到对应的规范替代写法：'],
      table: {
        headers: ['被拦截的写法或 API', '错误码', '规范替代做法'],
        rows: [
          [
            '`<script>`、`<script setup>` 和 `<script lang="ts">`',
            '`REQUIRE_SCRIPT_SETUP_TS`',
            '统一写成 `<script setup lang="ts">`（纯静态组件可省略脚本块）',
          ],
          [
            '`export default { data(), methods }`',
            '`NO_OPTIONS_API`',
            '直接在 `<script setup lang="ts">` 顶层写语句',
          ],
          ['`lang="jsx"`、`lang="tsx"` 和 JSX 节点', '`NO_JSX`', '把模板结构写回 `<template>` 块'],
          [
            '`<script setup>` 内顶层 `await`',
            '`NO_TOP_LEVEL_AWAIT`',
            '异步数据加载请放入 `.ts` 数据模块或 `[param].paths.ts`',
          ],
          [
            '`<style lang="scss/less">` 和 `<style module>`',
            '`NO_STYLE_PREPROCESSOR` / `NO_STYLE_MODULE`',
            '改用现代原生 CSS 和 `<style scoped>`',
          ],
          [
            '`import styles from "./a.css"` 或 `*.module.css`',
            '`UNSUPPORTED_CSS_IMPORT`',
            '共享外部 CSS 请写副作用导入 `import "@/styles/a.css"`；纯文本读取用 `?raw`',
          ],
          [
            '在 `.vue` 内直接写 `?worker`、`.wasm?init` 或 `virtual:*`',
            '`UNSUPPORTED_VITE_IMPORT`',
            '移入独立 `.ts` 工具模块再由组件导入，交由 Vite 8（Rolldown）原生打包',
          ],
          [
            '对静态资源、`?raw`、`?url` 或 `?inline` 使用命名导入',
            '`UNSUPPORTED_ASSET_NAMED_IMPORT`',
            '改为默认导入，例如 `import hero from "@/assets/hero.png"`',
          ],
          [
            '`withDefaults()` 与运行时 `defineProps([...])`',
            '`NO_WITH_DEFAULTS` / `INVALID_DEFINE_PROPS`',
            '改用 Vue 3.5 类型声明加解构默认值（支持导入类型）',
          ],
          [
            "在 `.vue` 内从 `'vue'` 导入运行时符号或 `import 'vue'`",
            '`UNSUPPORTED_VUE_IMPORT`',
            '改从 `vite-plugin-vue-static`、`@vue-static-template/node`、`@vue-static-template/core` 或 `@vue-static-template/core/reactivity` 导入；纯 `import type` 仍允许，`.vue` 外交由 Vite 原生处理',
          ],
          [
            '`reactive`、`toRefs`、`provide` 和 `inject`',
            '`BANNED_VUE_API`',
            '改用 `ref()`、`shallowRef()`、`computed()`、`watch()`、组合式函数和显式 props',
          ],
          [
            '`onMounted`、`onUnmounted` 等生命周期钩子',
            '`NO_LIFECYCLE_HOOK`',
            '把浏览器初始化逻辑直接写在 `<script setup lang="ts">` 顶层',
          ],
          [
            '`v-bind:`、`v-on:`、`v-slot:`、`v-text`、`v-once` 和 `v-memo`',
            '`NO_V_BIND_ALIAS`、`NO_V_ON_ALIAS`、`NO_V_SLOT_ALIAS`、`NO_V_TEXT`、`NO_V_ONCE` 和 `NO_V_MEMO`',
            '统一用 `:attr`、`@event`、`#slot` 和 `{{ expr }}` 简写（`v-bind:`、`v-on:`、`v-slot:` 在 `vue-static check` 中拦截，不阻断 `vite build`）',
          ],
          [
            '动态指令参数 `:[attr]`、`@[evt]` 和 `#[name]`',
            '`NO_DYNAMIC_DIRECTIVE_ARG`',
            '改用固定参数名或 `v-bind="obj"`',
          ],
          [
            '依赖响应式状态的 `<slot :name="refVar">`',
            '`NO_DYNAMIC_SLOT_NAME`',
            '仅支持静态表达式 `<slot :name="tab.id">`，运行时切换请改用 `v-if` 或 `v-show`',
          ],
          [
            '`@click="query = \'\'"`、`@click="count++"` 与 `@click="() => ..."`',
            '`NO_INLINE_EVENT_ASSIGNMENT` / `NO_ANONYMOUS_EVENT_HANDLER`',
            '刻意约束：抽成具名函数 `@click="clearQuery"`、`@click="handleAdd"` 或 `@click="select(id)"`',
          ],
          [
            '动态 `v-if` / `v-for` 块内使用 `defineAsyncComponent`、多根有状态子组件、复杂动态插槽或 `useId()`',
            '`NO_COMPONENT_IN_DYNAMIC_BLOCK`',
            '动态块支持无状态子组件和单根有状态子组件。请为子组件保留单个根元素，把异步组件移到块外，并通过 props 传入稳定且唯一的 ID',
          ],
          [
            '`<component :is>`',
            '`NO_DYNAMIC_COMPONENT`',
            '改用 `v-if` / `v-else-if` 明确列出各个组件',
          ],
          [
            '非法 `v-model` 表达式或不支持的组件修饰符',
            '`INVALID_V_MODEL` / `UNSUPPORTED_COMPONENT_V_MODEL`',
            '绑定到可写 `ref` 变量；组件 `v-model` 仅支持 `.trim` 和 `.number` 修饰符',
          ],
          [
            '`watch(..., { flush: "pre" })` 或 `watchEffect(..., { flush: "pre" })`',
            '`UNSUPPORTED_WATCH_FLUSH`',
            "仅支持 `flush: 'post'`（默认微任务批处理）或 `flush: 'sync'`",
          ],
          [
            'Markdown YAML Frontmatter 语法错误或非对象根节点',
            '`INVALID_FRONTMATTER`',
            '修正顶部 `---` 块内的 YAML 格式，并确保顶层为键值对映射对象',
          ],
          [
            '同一路由下 `.md` 和 `.vue` 等页面文件冲突',
            '`ROUTE_CONFLICT`',
            '保留唯一的页面源文件，或将其中一个移至不同路由路径',
          ],
          [
            '项目缺少 Vite 配置或未在 `vite.config.*` 中注册 `vueStatic()`',
            '`MISSING_VUE_STATIC_PLUGIN`',
            '在 `vite.config.ts` 的 `plugins` 中注册 `vueStatic()` 后重新运行 `vue-static check` 或 `inspect`',
          ],
          [
            '`diagnostics.rules` 中配置了未识别的规则码或拼写错误',
            '`UNKNOWN_DIAGNOSTIC_RULE`',
            '按提示修正为正确的内置错误码，或在自定义 `ContentExtension.diagnosticCodes` 中显式声明扩展诊断码',
          ],
          [
            '`<Teleport>`、`<Transition>`、`<KeepAlive>` 和 `<component :is>`',
            '`NO_BUILTIN_COMPONENT` / `NO_DYNAMIC_COMPONENT`',
            '分别改用 `<dialog>` 与 `popover`、CSS transition、`v-show` 和显式 `v-if`',
          ],
        ],
      },
      tip: {
        title: '为什么不默认放宽这些限制？',
        body: '单一规范和严格的编译期拦截保证了静态分析的确定性，使任意页面都能可靠产出 0 B JS 或可预测的轻响应式原生脚本。',
      },
    },
    {
      id: 'build-warnings',
      heading: '构建末段体检告警和常见体积排查',
      paragraphs: [
        '构建期包（如 `marked`、`shiki`）与浏览器工具不要混写在同一 `.ts` 模块中，否则打包器会保留裸副作用导入将其拖入 `assets/js/vendor/`；拆成独立模块即可消除构建末段的 `BARE_SIDE_EFFECT_VENDOR` 告警。',
        '常见体积与质量门禁可通过 [diagnostics.rules](../api/diagnostics-and-cli.html#diagnostics-rules) 精细控制：内联数据超过 16 KB 建议迁至静态 JSON 端点按需 `fetch()`；开启 `strictProps`、`strictStatic` 与 `reportStatic` 可拦截漏传 Props 与意外客户端脚本；图片尺寸审计（`MISSING_IMAGE_DIMENSIONS`、`OVERSIZED_IMAGE_DIMENSIONS`）默认关闭，可按需开启。',
      ],
    },
    {
      id: 'api-non-goals',
      heading: '长期非目标 API 与推荐替代',
      paragraphs: [
        '为了保持编译期可证明与零 VDOM 边界，下列 API 不会在核心框架中提供；遇到对应需求时直接采用推荐替代即可：',
      ],
      table: {
        headers: ['不提供的 API', '原因', '推荐替代'],
        rows: [
          [
            '`reactive` / `toRefs`',
            '深层 `Proxy` 解构易丢失响应性；`ref` 已覆盖全部场景',
            '`ref()` 持有对象，直接读写 `.value.xxx`',
          ],
          [
            '内置 SPA 全局状态库',
            '多页站点页面间不共享内存状态，内核不绑定 Pinia/Vuex',
            '按需使用 `@vue-static-template/use` 的 `defineStore()` 或 `useLocalStorage()`',
          ],
          [
            '`useRouter` / `RouterLink`',
            '没有客户端路由，每个页面都是真实 HTML',
            '原生 `<a :href="href(...)">`',
          ],
          [
            '`useFetch` / `useAsyncData`',
            '运行时数据层会引入水合与缓存语义',
            '构建期 `src/data/*.ts` 顶层 `await`，或浏览器 `fetch()` / `useAsyncAction()`',
          ],
          ['`defineStaticData`', '`.ts` 数据模块天然就是构建期数据', '普通 `src/data/*.ts` 模块'],
          ['`useHead`', '头部标签在构建期静态写入', '`definePageMeta({ title, meta, links })`'],
          [
            '`KeepAlive` / `Teleport` / `Suspense`',
            '依赖 VDOM 与运行时组件树',
            '原生 `<dialog>`、`popover` 和 `<details>`',
          ],
          [
            '`provide` / 生命周期钩子',
            '隐式跨层依赖与运行时钩子无法在构建期证明',
            '显式 props 加事件，顶层脚本即页面加载时执行',
          ],
        ],
      },
    },
  ],
}
