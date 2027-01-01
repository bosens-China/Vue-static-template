# Changelog

## [0.9.1](https://github.com/bosens-China/Vue-static-template/compare/lulu-v0.9.0...lulu-v0.9.1) (2027-01-01)


### Bug Fixes

* **lulu:** 迁移受控组件至 defineModel、同步视觉令牌并修复交互细节 ([9e8b0c0](https://github.com/bosens-China/Vue-static-template/commit/9e8b0c05140875a7c8acac053634eb1dd066b522))

## [0.9.0](https://github.com/bosens-China/Vue-static-template/compare/lulu-v0.8.1...lulu-v0.9.0) (2026-12-31)


### Features

* **lulu:** 支持实心图标、零 JS 可折叠树形菜单并优化布局滚动持久化与表格代码样式 ([d6a2f58](https://github.com/bosens-China/Vue-static-template/commit/d6a2f58c263f1647897b382802ce1d3df68899da))

## [0.8.1](https://github.com/bosens-China/Vue-static-template/compare/lulu-v0.8.0...lulu-v0.8.1) (2026-12-26)


### Bug Fixes

* **lulu:** 修复 Windows 字体与滚动条渲染并优化组件移动端及图标一致性 ([f632bc9](https://github.com/bosens-China/Vue-static-template/commit/f632bc9e950b1ed4fc63020ad432212589716bbd))

## [0.8.0](https://github.com/bosens-China/Vue-static-template/releases/tag/lulu-v0.8.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* **lulu:** 最低 peerDependencies 要求提升至 vite-plugin-vue-static >=0.23.0；LuGrid 与 LuLayout 默认响应式断点由 960px 调整为 1024px（LuLayout 新增 mobileBreakpoint）；LuDrawer 与 LuLayout 移除对 LuScrollbar 的强制内置依赖并改用原生轻量滚动条。

### Features

* **lulu:** 将 @vue-static-template/lulu 并入 monorepo 并落地组件与主题优化 ([063b1ae](https://github.com/bosens-China/Vue-static-template/commit/063b1aed7406140a6a319da449a3e6fda65f7bb6))
