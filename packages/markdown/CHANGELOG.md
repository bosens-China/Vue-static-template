# Changelog

## [0.22.0](https://github.com/bosens-China/Vue-static-template/compare/markdown-v0.21.0...markdown-v0.22.0) (2026-12-31)


### ⚠ BREAKING CHANGES

* **vite-plugin:** vite-plugin-vue-static 生产构建默认切换为 hash: 'all'、minifyHtml: true 并遵循 Vite 原生 build.minify 压缩；如需可读非压缩产物，请显式配置 hash: 'external' | 'none'、minifyHtml: false 与 build: { minify: false }。

### Features

* **vite-plugin:** 支持 build.assetsDir、作用域 CSS 提升、自动 canonical 并默认启用全量压缩与哈希 ([a401e47](https://github.com/bosens-China/Vue-static-template/commit/a401e472fa83c8ccc25595176e561f5fb0de3b56))

## [0.21.0](https://github.com/bosens-China/Vue-static-template/compare/markdown-v0.20.2...markdown-v0.21.0) (2026-12-31)


### Features

* **markdown:** 支持多语言目录路由扫描与内部链接重写 ([5e27ff9](https://github.com/bosens-China/Vue-static-template/commit/5e27ff99226df0539fbe43804acc368b1b12ce5c))

## [0.20.2](https://github.com/bosens-China/Vue-static-template/compare/v0.20.1...markdown-v0.20.2) (2026-12-24)


### Bug Fixes

* **markdown:** widen core and vite-plugin peerDependencies to 0.x range ([911477e](https://github.com/bosens-China/Vue-static-template/commit/911477e2c291e9b10af36ef40bf174c3545847ac))
