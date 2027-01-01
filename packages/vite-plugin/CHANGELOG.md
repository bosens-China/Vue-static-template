# Changelog

## [0.25.1](https://github.com/bosens-China/Vue-static-template/compare/vite-plugin-vue-static-v0.25.0...vite-plugin-vue-static-v0.25.1) (2027-01-01)


### Miscellaneous Chores

* **vite-plugin-vue-static:** Synchronize core versions

## [0.25.0](https://github.com/bosens-China/Vue-static-template/compare/vite-plugin-vue-static-v0.24.0...vite-plugin-vue-static-v0.25.0) (2026-12-31)


### ⚠ BREAKING CHANGES

* **vite-plugin:** vite-plugin-vue-static 生产构建默认切换为 hash: 'all'、minifyHtml: true 并遵循 Vite 原生 build.minify 压缩；如需可读非压缩产物，请显式配置 hash: 'external' | 'none'、minifyHtml: false 与 build: { minify: false }。

### Features

* **vite-plugin:** 支持 build.assetsDir、作用域 CSS 提升、自动 canonical 并默认启用全量压缩与哈希 ([a401e47](https://github.com/bosens-China/Vue-static-template/commit/a401e472fa83c8ccc25595176e561f5fb0de3b56))

## [0.24.0](https://github.com/bosens-China/Vue-static-template/compare/vite-plugin-vue-static-v0.23.0...vite-plugin-vue-static-v0.24.0) (2026-12-31)


### Features

* **vite-plugin:** 支持多语言静态路由、hreflang SEO 与开发期热更新 ([fd15c0a](https://github.com/bosens-China/Vue-static-template/commit/fd15c0abc71860d25e12937a60c081129142726c))

## [0.23.0](https://github.com/bosens-China/Vue-static-template/compare/vite-plugin-vue-static-v0.22.0...vite-plugin-vue-static-v0.23.0) (2026-12-26)


### Features

* **vite-plugin:** 自动注入样式客户端类型并支持 compact 分包与 HTML 压缩 ([5ba64f7](https://github.com/bosens-China/Vue-static-template/commit/5ba64f75f4a1b03ef9ee9bbc054b1d401a19d1f1))

## [0.22.0](https://github.com/bosens-China/Vue-static-template/compare/vite-plugin-vue-static-v0.21.0...vite-plugin-vue-static-v0.22.0) (2026-12-25)


### ⚠ BREAKING CHANGES

* **vite-plugin:** require explicit persist option for defineStore head zero-flash hydration

### Features

* **vite-plugin:** require explicit persist option for defineStore head zero-flash hydration ([2341cf5](https://github.com/bosens-China/Vue-static-template/commit/2341cf582ff669a55767ae2a859b78a3b6e0633f))

## [0.21.0](https://github.com/bosens-China/Vue-static-template/compare/v0.20.1...vite-plugin-vue-static-v0.21.0) (2026-12-24)


### Features

* **vite-plugin:** inject zero-flash head scripts for persistent defineStore htmlAttrs ([d35180f](https://github.com/bosens-China/Vue-static-template/commit/d35180f4fa08c2dad4eeb7d279d0ff0a1e33c657))
