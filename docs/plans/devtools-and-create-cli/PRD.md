# 开发编译面板与官方脚手架

- 状态：已成型
- 基线：[现行 PRD](../../PRD.md)

## 背景与目标

静态编译的核心价值在于「源码像 Vue、产物接近手写 HTML/CSS/JS」，但开发者目前只能通过构建终端日志了解产物结构与 JS 归因，新项目起步也需要手工拼装配置、类型声明和脚本。

本计划补齐可视化编译透视体验与一键初始化脚手架，降低新用户上手成本与调试门槛。

## 新增、变更与移除

1. **开发环境编译分析面板（`/__vue-static/`）**：
   - 仅在 `vite dev` 启用，生产构建 0 B 注入。
   - 复用现有 Playground 产物树展示、`reportStatic` 归因分析（`chunk-reasons.ts`）与编译期擦除证明（`prove-safe.ts`）的结构化数据。
   - 直观展示每个页面的 HTML/CSS/JS 体积、组件引入 JS 的链路、哪些 `ref` 被 0 B 擦除、哪些变量触发了共享响应式内核及具体原因。
2. **官方脚手架 `create-vue-static`（`pnpm create vue-static`）**：
   - 提供 `minimal`、`blog`、`docs` 和 `landing` 四个模板。
   - 自动初始化 Vite 8 配置、`tsconfig.json`、`env.d.ts`（接入 `vite-plugin-vue-static/client`）、路径别名、基础布局、可选 UnoCSS、`vue-static check` 校验脚本，以及面向 AI 编程助手的 `AGENTS.md` 说明。

## 范围与非目标

- 编译面板不作为生产运行时功能打包进站点产物。
- 暂不新增自定义多规则 ESLint 插件：现阶段以 `vue-static check` 命令（含 `--format json`）与增强编译诊断为准；后续是否评估「单规则直接桥接 `@vue-static-template/core`、绝不维护第二套 Oxc/ESTree 校验逻辑」的薄壳 `@vue-static-template/eslint-plugin`，待实际使用反馈后再拍板。

## 验收标准

- 开发环境访问 `/__vue-static/` 可浏览全站页面列表、编译产物预览、JS 归因链路和响应式擦除原因，生产构建不包含面板代码。
- 通过 `create-vue-static` 生成的各模板均可直接通过 `pnpm build`、`pnpm typecheck` 与 `vue-static check`。

## 对后续计划的影响

- 本计划为当前已确认路线图的收尾工具链里程碑；完成前保持与前序计划的 API 和模板约定同步。
