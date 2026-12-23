# SFC 双向检查器、桶文件解包与极速工具链演进计划

- 状态：已成型
- 基线：[Vue Static Template 产品基线（PRD）](../../PRD.md)
- 依赖：无（可独立排期；其 `usePage()` 与模板诊断能力与 [Hooks 能力增强、诊断追踪与官方可选 Hooks 包演进计划](../hooks-and-dx-roadmap/PRD.md) 协同）

## 背景与目标

面向 AI 高频编写代码与快速迭代场景，构建一套**毫秒级、少步骤、单入口覆盖常见错误**的静态检查体系：

- 将 `.vue` 文件的核心检查重心收归 `@vue-static-template/core` 的 `checkSfc()`，打通 `<template>` 检查、`<script setup>` 检查以及两者的**双向对应校验**；
- 停止在 ESLint 解析器生态上做重投入（不自造也不 fork `vue-eslint-parser`），转向与 Vite 8 / Oxc 同源的 **Oxlint** 极速插件体系，并与 **TS 7（`tsgo`）** 极速类型检查路线对齐；
- 同步解决真实 AI 使用反馈中的两个高频摩擦：组件库根入口聚合导入（桶文件单层静态解包）与 `LARGE_IMAGE_ASSET` 对未引用 `src/` 历史素材的误报噪音。

## 新增、变更与移除

### 阶段一：`.vue` 模板与脚本双向对应检查（`checkSfc()` 核心闭环）

在 `@vue-static-template/core`（基于现有 `@vue/compiler-sfc` 模板 AST 与 Oxc 脚本 AST）补齐以下毫秒级静态检查，并统一经 `vue-static check` 暴露：

1. **模板 → 脚本正向对应**
   - **未声明标识符检查**：校验插值 `{{ expr }}`、指令 `:attr` / `v-if` / `v-for` / `v-show` / `v-model` 与事件 `@event` 中的自由标识符，必须来自 `<script setup>` 声明、`defineProps` 解构、`v-for` / `#slot` 局部变量或合法内置全局白名单，精准捕获拼写错误。
   - **未导入组件标签检查**：校验模板中使用的自定义组件标签（兼容 PascalCase 与 kebab-case）已在 `<script setup>` 中导入，精准捕获 `<LuButon>` 等漏导或拼写错误。
   - **`usePage()` 合法字段检查**：结合 `page-narrow.ts` 校验 `page.<field>` 访问，捕获 `page.routePath`、`page.path` 等高频误写并提示 `pathname` / `route`。
   - **`useTemplateRef` 双向核对**：校验脚本中 `useTemplateRef('name')` 在模板内存在对应 `ref="name"`（动态块与静态元素均覆盖）。
2. **脚本 → 模板反向对应**
   - **未使用组件导入检查**：识别 `<script setup>` 导入但未在 `<template>` 或 `<script>` 中使用的 `.vue` 组件。
   - **未使用顶层绑定检查**：识别 `<script setup>` 中声明但在脚本与模板两处均未被引用的 `ref`、`computed` 与局部函数（弥补纯 JS Linter 看不见 `<template>` 的盲区）。
3. **模板结构与常见错误检查**
   - 捕获重复属性、孤立或重复 `v-else`、空绑定表达式以及明显非法的 HTML 交互嵌套（如 `<a>` 嵌套 `<a>`、`<button>` 嵌套 `<button>`）。

### 阶段二：真实 AI 反馈 DX 治本修复

4. **组件库桶文件（Barrel）单层静态解包**
   - 扩展 `packages/core/src/sfc/analyze-script.ts` 与解析器，支持编译期静态解析桶文件（如 `@vue-static-template/lulu` 根入口）中的单层 `.vue` 重导出（`export { default as LuButton } from './LuButton.vue'`），将 `import { LuLayout, LuButton } from '@vue-static-template/lulu'` 在编译期精准拆解为对应 `.vue` 子路径导入。
   - 保持 100% 极致按需编译，未导入组件的模板、脚本与 CSS 零加载、零打包；同步解锁 `@vue-static-template/lulu` 根入口聚合导出。
5. **`[LARGE_IMAGE_ASSET]` 仅对实际被引用的 `src/` 图片告警**
   - `vue-static check --full` 复盘各页面编译产出的真实静态资源引用清单，对 `src/` 下仅扫描实际被引用的大图，停止对未引用历史残留素材误报。
   - `public/` 目录因构建时会整目录拷入 `dist/`，继续保留大图告警。

### 阶段三：迁移至 Oxlint 极速插件生态与 TS 7（`tsgo`）对齐

6. **Oxlint 薄桥接与 ESLint 路线收口**
   - 验证当前 Oxlint 版本对 JS Plugins 及 `.vue` 文件的处理能力，提供极薄的 Oxlint 插件将 `checkSfc()` 双向检查与外部编译宏防护接入 Oxlint，实现单入口毫秒级同时覆盖通用 JS/TS 规则与 `.vue` 双向规则。
   - 现有 `@vue-static-template/eslint-plugin` 转入低维护兼容态（不再开发自定义模板 AST 解析器），并规划本仓库与 `create-vue-static` 脚手架向 Oxlint 迁移。
7. **TS 7（`tsgo`）极速类型检查路线对接**
   - `.ts` 模块类型检查跟进并适配 `tsgo` 极速工具链；`.vue` 深度泛型与跨文件类型检查作为组件库与进阶场景的可选增强，随 Volar 对 `tsgo` 的官方适配平滑演进。

## 范围与非目标

- **不从头手写 `.vue` HTML / 模板解析器**，也不 fork 维护自定义 `vue-eslint-parser`：继续复用 `@vue/compiler-sfc` 与 Oxc 原生解析能力。
- **不把 `checkSfc()` 写成第二套 TypeScript 类型推断器**：复杂跨文件泛型与深层接口推导仍由 TS 7（`tsgo`）与 Volar 负责，`checkSfc()` 聚焦毫秒级高确定性双向静态检查。
- **不支持任意多层动态 re-export 或运行时计算导出**：桶文件解包严格限定在静态可解析的 `.vue` 重导出，保证构建确定性与速度。

## 验收标准

- **阶段一**：`checkSfc()` 与 `vue-static check` 毫秒级稳定捕获模板未声明变量/函数、未导入组件标签、`page.routePath` 误写、`useTemplateRef` 名称不匹配、未使用组件/绑定及非法模板结构，在 `site/` 全站零误报通过。
- **阶段二**：`import { LuLayout, LuButton } from '@vue-static-template/lulu'` 等单层桶文件重导出可正确编译且只打入被引用组件产物；`check --full` 不再对 `src/assets/` 未引用残留大图误报，同时保留 `public/` 与已引用大图告警。
- **阶段三**：完成 Oxlint 适配可行性验证与薄插件落地（或清晰记录当前 Oxlint 上游限制与补齐方案），全仓及脚手架 Lint 速度实现量级提升。

## 对后续计划的影响

- 阶段一与阶段二完成后，AI 与人类编写页面和消费 `@vue-static-template/lulu` 的常见低级错误可在毫秒级门禁中被拦截，无需依赖笨重的全量类型检查即可获得高置信度反馈。
- 阶段三完成后，仓库与脚手架将形成全 Rust / Go 原生极速工具链闭环（Vite 8 + Oxc + Rolldown + Lightning CSS + Oxlint + `tsgo`）。
