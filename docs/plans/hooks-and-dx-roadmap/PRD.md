# Hooks 能力增强、诊断追踪与官方可选 Hooks 包演进计划

- 状态：已成型
- 基线：[Vue Static Template 产品基线（PRD）](../../PRD.md)
- 依赖：部分能力与 [Vue 3.3–3.6 能力对齐与编译器演进路线图](../vue-evolution-roadmap/PRD.md) 协同（`onWatcherCleanup`、延迟激活与内部 `effectScope`）

## 背景与目标

将框架的组合式函数（`useXxx` Hooks）能力打磨至与组件同等灵活的水平，覆盖 95% 以上真实业务场景，同时借助编译期调用链追踪（Owner Stack）和清晰的「构建期 vs 浏览器」分工规范，大幅降低排错与心智成本；并通过独立可选包 `@vue-static-template/use` 按需提供高频实用 Hooks，避免污染核心包体积与 API 面积。

## 新增、变更与移除

### 阶段一：Hooks 灵活度补强、响应式动态 `useTemplateRef` 与 Owner Stack

1. **Hooks 模板与双向绑定短板修复**
   - 修复对象形态 `v-model` 写入缺陷：`const search = useSearch()` 配合 `<input v-model="search.keyword" />`（以及深层路径 `v-model="search.form.email"`）通过轻量运行时赋值辅助函数兼容 `Ref` 写入（`isRef` 则写 `.value`，否则常规赋值），避免覆写 `ref` 盒子破坏响应性。
   - 放宽 composable 调用识别与模板解包：支持命名空间成员调用（如 `hooks.useCounter()`），补齐数组下标（如 `pair[0]`）与深层嵌套属性在模板中的自动 `unref` 解包。
   - 补齐跨组件轻量共享状态（模块顶层 `ref` 导出 `useCart()` / `useTheme()`，并校验与延迟激活配合时的模块单例性）及响应式 prop 传入 hook（`() => prop` + `toValue`）的契约测试。
2. **动态 `useTemplateRef` 升级为响应式 `shallowRef`（替代生命周期钩子与私有清理宏）**
   - 0 B 擦除档继续沿用轻量 `querySelector` getter（零字节增量）。
   - 响应式内核档中，处于动态 `v-if` / `v-for` 内的 `useTemplateRef` 升级为真正的响应式 `shallowRef`：元素挂载时写入真实 DOM 节点，分支切换或移除时写回 `null`。
   - 使标准 Vue 3.5 的 `watch(elRef, ...)` 和 `watchEffect((onCleanup) => ...)` 原生接管 ECharts、地图、编辑器、`ResizeObserver` 和 `IntersectionObserver` 的初始化、销毁与重建，零新增私有 API。
3. **Owner Stack（编译期组件与模块调用链追踪）**
   - 在 `CompilePageContext` 维护编译期 `ownerStack`（记录页面路由、布局、父组件调用点行列号与目标模块）。
   - 发生编译错误或告警（如 `STATIC_EVAL_ERROR`、`MISSING_REQUIRED_PROP`、`NO_COMPONENT_IN_DYNAMIC_BLOCK`）时，自动将调用链填充至 `CompileDiagnostic.related` 并以树形路径输出，零浏览器运行时开销。
   - 同步接入 `strictStatic` 违规告警、构建期 `reportStatic` 与开发期 Devtools，使意外客户端 JS 归因精确到完整组件引用链。

### 阶段二：纯状态 Hooks 静态初值与构建期/浏览器分工规范

4. **纯状态 `useXxx` 编译期安全初值试跑**
   - 对本地纯状态 `useXxx` 组合式函数（如 `useTabs('overview')`、`useCounter(10)`、`usePagination(1)`），在构建期采用保守沙箱试跑一次，提取返回的初始 `ref` / `computed` 值写入静态 HTML，消除抽离 hook 导致的首屏空白与布局抖动。
   - 严格安全回退：一旦试跑期间触及浏览器全局对象（`window`、`document`、`localStorage` 等）、网络请求、定时器或任何异常，立即静默放弃静态初值并回退至纯客户端初始化，绝不中断构建。
5. **构建期与浏览器环境分离规范（不抄 React `browser()`）**
   - 在官方文档站与 Skill 沉淀 6 类高频场景标准分工速查表（静态 `.ts` 数据模块、具名事件函数、`useTemplateRef`、动态 `import()` 第三方浏览器库、持久化状态范式和静态占位 + 客户端初始化）。
   - 优化浏览器全局对象降级后触发 `STATIC_EVAL_ERROR` 的诊断 `hint`，直接给出「静态默认 `ref` + 浏览器赋值」或 `useXxx` 的可复制修复示例。

### 阶段三：独立可选官方包 `@vue-static-template/use`

6. **按需引入的轻量实用 Hooks 包（Monorepo 独立包）**
   - 参照 `@vue-static-template/markdown` 与 `@vue-static-template/lulu` 的包边界，新建独立可选包 `@vue-static-template/use`：零 `'vue'` 依赖、直接基于 `@vue-static-template/core/reactivity` 实现、100% 支持 ESM Tree-shaking，未安装或未导入时零字节开销。
   - 首期聚焦高频刚需集合：
     - DOM 与副作用：`useElementEffect`（基于响应式 `useTemplateRef` + `watchEffect`）、`useEventListener`、`useResizeObserver`、`useIntersectionObserver`、`useClickOutside` 和 `useMediaQuery`；
     - 状态与异步：`useAsyncAction`、`useLocalStorage` / `useSessionStorage`（支持静态占位默认值防首屏闪烁）和 `useDebounce` / `useThrottle`。
   - 深度对接上游 `onWatcherCleanup` 与内部 `effectScope` 清理机制，确保在动态区域切换与未来动态有状态子组件卸载时自动释放定时器、事件监听和观察器。

## 范围与非目标

- **不将业务 Hooks 塞入核心包**：`@vue-static-template/core` 与 `vite-plugin-vue-static` 仅保留底层响应式原语与编译期宏，实用业务 Hooks 统一留在可选包 `@vue-static-template/use`。
- **不引入 `onMounted` / `onUnmounted` 生命周期钩子**：元素级挂载与销毁统一经响应式 `useTemplateRef` + `watchEffect`（或 `@vue-static-template/use` 的 `useElementEffect`）解决。
- **不直接复制 React `browser()` API**：先通过明确分工规范、静态占位默认值和手把手编译提示覆盖真实需求，不凭空新增运行时抽象。
- **不公开 Fragment Ref API**：多节点统一管理收口为内部 `DomBlock` 原语（归属 `vue-evolution-roadmap`）。

## 验收标准

- **阶段一**：对象形态与深层路径 `v-model`、命名空间 `*.useXxx()`、数组下标/深层 `unref` 与跨组件共享状态全部通过单测与集成测试；动态 `v-if` / `v-for` 下的 `useTemplateRef` 在内核档能触发 `watch`/`watchEffect` 创建、销毁与重建，且 0 B 擦除档体积零增长；`STATIC_EVAL_ERROR`、`MISSING_REQUIRED_PROP` 和 `strictStatic` 告警稳定输出完整 Owner Stack 路径。
- **阶段二**：纯状态 `useXxx` 在静态 HTML 中正确渲染初始值，含浏览器 API 或副作用的 `useXxx` 稳定静默回退不报错；文档站与 Skill 上线构建期/浏览器分工指南。
- **阶段三**：`@vue-static-template/use` 在 Dev 与 Build 均与核心共享单份响应式内核、支持精准 Tree-shaking（单引 1 个 hook 不带入无关代码），并在 `site/` 或示例项目中完成狗食验证。

## 对后续计划的影响

- 阶段一完成后，Hooks 在复杂表单、图表/编辑器集成与跨组件状态管理中的暗坑基本清零，Owner Stack 也将直接放大 `vue-evolution-roadmap` 中延迟激活与 `inspect` 的可观测性价值。
- 阶段三的 `@vue-static-template/use` 将与 `@vue-static-template/lulu`、`@vue-static-template/markdown` 形成完整的官方按需生态矩阵，同时保持核心框架极简克制。
