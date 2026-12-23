# 文档索引

## 现行产品决策

- [Vue Static Template 产品基线（PRD）](./PRD.md)（含[支持语法清单](./prd/syntax-spec.md)）
  - 长期设计原则：五条核心原则、十条 DX 与 API 克制原则、新增公共 API 的四道门槛
  - 公共 API 三层心智模型（日常核心 12 个 / 进阶按需 / 框架扩展）、`diagnostics.rules` 优先级和长期非目标 API 清单

## 未来计划

- [Vue 3.3–3.6 能力对齐与编译器演进路线图](./plans/vue-evolution-roadmap/PRD.md)（基线：现行 PRD）
  - 分四阶段推进：泛型组件与 `onWatcherCleanup` → `defineModel` 收口核心版 → Vue 3.5 子集延迟激活（Lazy Hydration）→ 内部 `effectScope` / `DomBlock` 与动态有状态子组件演进
- [Hooks 能力增强、诊断追踪与官方可选 Hooks 包演进计划](./plans/hooks-and-dx-roadmap/PRD.md)（基线：现行 PRD）
  - 分三阶段推进：Hooks 灵活度补强、响应式动态 `useTemplateRef` 与 Owner Stack → 纯状态 `useXxx` 静态初值试跑与构建期/浏览器规范 → 独立可选包 `@vue-static-template/use`
- [构建引擎性能与客户端运行时容错演进计划](./plans/engine-perf-and-resilience/PRD.md)（基线：现行 PRD）
  - 分三阶段推进：孤岛容错 `safeMount`、隐式事件批处理与列表快路径 → 重复子组件循环初始化与复杂动态行 `<template>` 克隆 → 构建依赖图与千页有限并发编译
- [SFC 双向检查器、桶文件解包与极速工具链演进计划](./plans/oxlint-and-sfc-checker/PRD.md)（基线：现行 PRD）
  - 分三阶段推进：`<template>` ↔ `<script>` 双向检查闭环 → 桶文件单层静态解包与 `LARGE_IMAGE_ASSET` 降噪 → Oxlint 极速插件迁移与 TS 7（`tsgo`）对齐

## 官方文档站结构

文档站（`site/`）按渐进式学习路径组织，导航分为四层：

- **快速开始**：设计初衷、快速上手和 AI 接入。
- **开发指南**：SFC 语法、轻响应式、样式、路由和构建性能。
- **实用 Recipes**：每个真实场景只给一种推荐写法（导航高亮、博客目录与分页、Frontmatter 校验、RSS 与 Sitemap、静态搜索、主题切换与表单、远程 API 与第三方库、子目录部署与排查意外 JS）。
- **架构与进阶**：迁移、TypeScript、ESLint、格式化、Node.js 编程式编译和编译内核。

API 参考同样按三层组织：日常开发核心、进阶按需（诊断策略与 `verify` 工作流）和编程式与扩展 API。内容源位于 `site/src/data/{docs,api}/`。

## 其他文档

- [自用体验与改进反馈（历史归档）](./dogfooding-feedback.md)
