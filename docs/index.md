# 文档索引

## 现行产品决策

- [Vue Static Template 产品基线（PRD）](./PRD.md)（含[支持语法清单](./prd/syntax-spec.md)）
  - 长期设计原则：五条核心原则、十条 DX 与 API 克制原则、新增公共 API 的四道门槛
  - 公共 API 三层心智模型（日常核心 12 个 / 进阶按需 / 框架扩展）、`diagnostics.rules` 优先级和长期非目标 API 清单

## 官方文档站结构

文档站（`site/`）按渐进式学习路径组织，导航分为四层：

- **快速开始**：设计初衷、快速上手和 AI 接入。
- **开发指南**：SFC 语法、轻响应式、样式、路由和构建性能。
- **实用 Recipes**：每个真实场景只给一种推荐写法（导航高亮、博客目录与分页、Frontmatter 校验、RSS 与 Sitemap、图片处理与防 CLS、静态搜索、主题切换与表单、远程 API 与第三方库、构建期与浏览器分工、子目录部署与排查意外 JS）。
- **架构与进阶**：迁移、TypeScript、Oxlint 与 SFC 检查、格式化、Node.js 编程式编译和编译内核。

API 参考同样按三层组织：日常开发核心、进阶按需（诊断策略与 `verify` 工作流）和编程式与扩展 API。内容源位于 `site/src/data/{docs,api}/`。

## 其他文档

- [自用体验与改进反馈（历史归档）](./dogfooding-feedback.md)
