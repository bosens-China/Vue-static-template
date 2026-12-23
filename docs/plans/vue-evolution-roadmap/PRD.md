# Vue 3.3–3.6 能力对齐与编译器演进路线图

- 状态：已成型
- 基线：[Vue Static Template 产品基线（PRD）](../../PRD.md)
- 依赖：无

## 背景与目标

在 Vue 3.6 Vapor 逐步落地后，「零虚拟 DOM」本身不再是唯一差异化标签。本计划围绕框架核心护城河——**静态 HTML 优先、三档按需运行时成本、默认可读无黑盒产物、JS 来源可精确追踪**——按投入产出比吸收 Vue 3.3–3.6 的高价值能力，进一步提升组件库开发体验（尤其是 `@vue-static-template/lulu`）和真实站点的首屏性能。

## 新增、变更与移除

### 阶段一：低成本高收益 DX 与稳定性加固

1. **泛型组件支持（`<script setup lang="ts" generic="T">`）**
   - 解析 `<script setup>` 上的 `generic` 属性（含 `extends` 约束与多泛型参数），将泛型参数名注入 `packages/core/src/sfc/type-resolve/` 类型解析作用域，使 `defineProps<Props<T>>()`、`defineEmits<{ select: [item: T] }>()` 与必填 props 检查稳定工作，零运行时体积开销。
   - 在 `prove-safe.ts` 0 B 擦除安全判定中，将未约束的泛型参数 `T`（如 `ref<T | null>(null)`）保守视为可能持有非基本类型，防止对象状态被误擦除。
   - 配合现有 `defineSlots` 补齐 `vue-tsc`、编译器单测与 LuLu UI 数据组件场景验证。
2. **`onWatcherCleanup()` 与多清理回调修复**
   - 在 `@vue-static-template/core/reactivity` 维护活跃 watcher 清理注册栈，新增可 Tree-shake 的 `onWatcherCleanup(cleanupFn, failSilently?)` 导出（同步透传至三层包导出与运行时触发判定）。
   - 将 `watch.ts` 内 `createCleanupRunner` 由单槽变量改为回调数组，修复同一 `watch` / `watchEffect` 内多次注册 `onCleanup` 互相覆盖的问题。
3. **既有能力契约加固**
   - 补齐 Vue 3.4 同名 `v-bind` 简写（静态/动态组件传参、连字符转驼峰、插槽、动态块内 `:key`）的集中回归测试。
   - 补齐 `Map`、`Set` 和数组派生 `computed` 稳定性及多层 `computed` 串联 `watch` / `watchEffect` 的一致性测试。
   - 保持 `defineEmits` 编译器零成本双兼容（具名元组与调用签名重载）；文档、诊断提示、脚手架和 Skill 统一推荐具名元组写法。

### 阶段二：表单与弹窗组件体验升级

4. **`defineModel` 收口核心版**
   - 支持默认 `const model = defineModel<T>(options?)` 与具名 `const open = defineModel<boolean>('open', { default: false, required?: boolean })`。
   - 编译期自动展开并注册对应 prop（`modelValue` / `open`）与 emit（`update:modelValue` / `update:open`），无缝复用现有调用侧 `v-model` 与 `v-model:arg` 编译链路。
   - 在共享响应式内核新增轻量 `useModel` 辅助函数，完整覆盖父组件绑定 `v-model`（受控同步）与未绑定（子组件独立本地状态）双模式。
   - 首期明确禁止 `[model, modifiers]` 数组解构与 `get` / `set` 转换器，触发清晰编译期报错引导。

### 阶段三：首屏性能跃升 — 延迟激活（Lazy Hydration）

5. **Vue 3.5 官方子集延迟激活**
   - 新增编译期识别的 `defineAsyncComponent({ loader: () => import('./Xxx.vue'), hydrate })` 及三种核心激活策略：
     - `hydrateOnVisible(options?: IntersectionObserverInit)`（默认支持提前量配置，如 `rootMargin`）；
     - `hydrateOnIdle(maxTimeout?: number)`；
     - `hydrateOnMediaQuery(query: string)`。
   - **静态 HTML 不变**：组件在构建期依然完整渲染为静态 HTML，不产生白屏或占位闪烁。
   - **按需动态拆包**：页面入口 JS 将对应组件的静态 `import` 转为条件触发的原生动态 `import()`，自动复用 Vite 8 / Rolldown 拆包并将组件及其重型第三方 `vendor/` 移出首屏 `<link rel="modulepreload">`；纯静态组件（0 JS）挂延迟策略时静默直出不生成调度代码；多根节点组件依托内部 `DomBlock` 统一接入 `IntersectionObserver` 观察，无需额外包裹标签。
   - **动态 Props 联动**：父组件在子组件激活前变更响应式 prop 时跳过无效更新；激活瞬间读取最新值传入初始化，激活后恢复正常响应式联动。
   - **可观测性**：`inspectSite()`、`vue-static inspect` 和开发期 Devtools 区分展示「首屏 JS」与「延迟激活 JS」体积。
   - **严格边界**：`loader` 仅允许静态字符串字面量路径；编译期明确拒绝 `loadingComponent`、`errorComponent`、`delay`、`timeout` 和 `suspensible` 等 SPA 异步壳选项。

### 阶段四：底层统一清理与动态有状态子组件（中长期）

6. **内部统一资源作用域（`effectScope`）与内部 `DomBlock` 原语**
   - 先在 `@vue-static-template/core/reactivity` 内实现支持父子嵌套的内部资源作用域（暂不公开 `effectScope()` API），统一管理并一键释放动态 `v-if` / `v-for` 区域内的 `effect`、`watch` 和 `watchEffect` 订阅。
   - 在 `packages/core/src/runtime/dom/` 内将 `v-if` 锚点范围、keyed `v-for` 多节点行与多根节点片段收拢为统一的内部 `DomBlock` 原语（支持整组搬移 `moveBefore`、整体移除 `remove` 和联动资源释放 `dispose`，不公开 Fragment Ref API，保持可 Tree-shake）。
7. **动态块有状态子组件演进（独立后续里程碑）**
   - 依托内部资源作用域与 `DomBlock`，设计有状态子组件的客户端 DOM 构造工厂与 keyed 列表复用更新 props 机制，逐步评估并解除动态 `v-if` / `v-for` 内有状态子组件的 `NO_COMPONENT_IN_DYNAMIC_BLOCK` 限制。

## 范围与非目标

- **不做同组件内混合擦除与内核**：当组件已引入共享响应式内核时，不再为同组件内部分标量单独生成编译期擦除代码，避免为了极小收益引入跨世界依赖复杂度。
- **暂不支持 CSS `v-bind()`**：继续统一使用 `:style="{ '--accent': accent }"` 和 `var(--accent)`，避免多根节点、动态根节点和嵌套根组件的隐式挂载暗坑，并保持产出 HTML / CSS 透明可读。
- **不引入默认全局事件委托**：继续采用元素直接 `addEventListener` 绑定，保持与浏览器原生事件冒泡和 `stopPropagation()` 语义完全一致。
- **暂不重写响应式依赖图为 `alien-signals`**：现有内核轻量且未触及性能瓶颈，仅作为未来极端大数据量场景的技术储备。
- **动态块静态骨架 `<template>` 克隆**：保留为按实测体积与渲染耗时触发的未来观察项，不做提前优化。

## 验收标准

- **阶段一**：泛型组件在单文件、跨文件泛型接口、`extends` 约束、`defineSlots` 和 `vue-tsc` 下全部通过，且未约束泛型 `ref<T>` 不会误入 0 B 擦除档；`onWatcherCleanup` 与多回调 `onCleanup` 在同步/微任务和停止清理场景下行为对齐 Vue 3.5；新增同名简写与集合派生 `computed` 稳定性测试全部通过。
- **阶段二**：`defineModel` 默认与具名双向绑定在受控、非受控、初始静态 HTML 渲染和动态交互下全部通过，禁止的高级选项产生明确诊断码与修复提示；零回归影响既有 `v-model` 组件。
- **阶段三**：`site/` 狗食验证（如 `SiteSearch`、`LuDrawer`、`LuBackTop` 和文档页下方演示组件）实测首屏 `modulepreload` 与首屏 JS 字节下降；动态 props 在激活前后行为一致；禁止的 SPA 异步选项在编译期与 `checkSfc()` 中可靠拦截；`inspect` 输出准确区分首屏与懒加载体积。
- **阶段四**：内部资源作用域在反复切换动态 `v-if` 与增删 `v-for` 行时无订阅泄漏；所有新增能力均补齐纯静态、0 B 擦除和共享内核三档一致性测试，并同步更新用户文档与 Skill。

## 对后续计划的影响

- 阶段一与阶段二完成后，`@vue-static-template/lulu` 组件库可直接升级泛型数据组件（`Table`、`Select`、`List`、`Tabs` 和 `Tree`）并大幅精简表单与浮层组件的双向绑定样板代码。
- 阶段三完成后，`site/` 文档站与基于本框架构建的博客/官网可在不改变纯 Vue 3 SFC 开发体验的前提下，实现与 Astro Islands 相当甚至更轻量的首屏 JS 瘦身效果。
- 阶段四的内部资源作用域将成为未来任何动态挂载能力与清理生命周期的统一底层契约。
