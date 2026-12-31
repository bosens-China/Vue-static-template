# 文档索引

## 现行产品决策

- [Vue Static Template 产品基线（PRD）](./PRD.md)（含[支持语法清单](./prd/syntax-spec.md)）
  - 长期设计原则：五条核心原则、十条 DX 与 API 克制原则、新增公共 API 的四道门槛
  - 公共 API 三层心智模型（日常核心 12 个 / 进阶按需 / 框架扩展）、`diagnostics.rules` 优先级和长期非目标 API 清单
  - 官方多站点文档架构：`sites/{home,framework,lulu,hooks}` 零耦合拆分与 `sites/dist/` 拼装基线

## 官方文档站结构

官方文档由 4 个零耦合独立子站拼装输出至 `sites/dist/`（均采用语言在外层的 `/<mod>/` 与 `/en/<mod>/` 路由，并各自隔离 `build.assetsDir`）：

- **总门户（`sites/home`）**：`/` 与 `/en/`，Next.js 风格极简产品门户、根 `/llms.txt` 总索引与 `/404.html`。
- **核心框架（`sites/framework`）**：`/framework/` 与 `/en/framework/`，覆盖快速开始、开发指南、实用 Recipes、工具链与进阶、API 字典索引与严格隔离的在线游乐场。
- **LuLu 组件库（`sites/lulu`）**：`/lulu/` 与 `/en/lulu/`，`@vue-static-template/lulu` 指南与全部零 VDOM 组件交互演示。
- **Hooks 组合式函数（`sites/hooks`）**：`/hooks/` 与 `/en/hooks/`，`@vue-static-template/use` 指南与全部 12 个 Hook 独立参考页。

## 其他文档

- [自用体验与改进反馈（历史归档）](./dogfooding-feedback.md)
