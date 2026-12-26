# Changelog

## [0.8.1](https://github.com/bosens-China/Vue-static-template/compare/lulu-v0.8.0...lulu-v0.8.1) (2026-12-26)


### Bug Fixes

* **lulu:** 修复 Windows 字体与滚动条渲染并优化组件移动端及图标一致性 ([f632bc9](https://github.com/bosens-China/Vue-static-template/commit/f632bc9e950b1ed4fc63020ad432212589716bbd))

## [0.8.0](https://github.com/bosens-China/Vue-static-template/compare/lulu-v0.7.1...lulu-v0.8.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* **lulu:** 最低 peerDependencies 要求提升至 vite-plugin-vue-static >=0.23.0；LuGrid 与 LuLayout 默认响应式断点由 960px 调整为 1024px（LuLayout 新增 mobileBreakpoint）；LuDrawer 与 LuLayout 移除对 LuScrollbar 的强制内置依赖并改用原生轻量滚动条。

### Features

* **lulu:** 将 @vue-static-template/lulu 并入 monorepo 并落地组件与主题优化 ([063b1ae](https://github.com/bosens-China/Vue-static-template/commit/063b1aed7406140a6a319da449a3e6fda65f7bb6))
