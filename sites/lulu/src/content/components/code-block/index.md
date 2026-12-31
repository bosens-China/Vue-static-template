---
name: LuCodeBlock
slug: lu-code-block
title: 高亮代码块
category: 内容与文档
order: 29
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuCodeBlock.vue'
usageCode: '<LuCodeBlock title="App.vue" lang="vue" :code="src" :highlighted-html="html" />'
summary: '内置 Shiki 双主题（github-light / github-dark）语法高亮承接器与一键复制按钮，支持前缀标签、纯 CSS 行号与最大高度滚动。'
---

用于展示预渲染的语法高亮代码并提供一键剪贴板复制。在构建期通过 Shiki 生成双主题高亮 HTML，运行时零高亮库开销并自动响应亮暗主题切换；顶栏复制按钮采用 `32px` 轻量化 ghost 交互样式（悬停显现边框与底色），且当 `title` 为空或与 `lang` 忽略大小写相同时自动去重隐藏冗余语言标签。

## 代码演示

:::demo highlight
title: 双主题 Shiki 语法高亮与一键复制
description: 切换顶栏亮色 / 暗色模式时，代码块背景与每个语法 Token 配色会实时同步切换。
:::

:::demo options
title: 前缀标签、纯 CSS 行号与限高滚动
description: 通过 label 标记代码用途，开启 lineNumbers 使用纯 CSS 计数器显示行号（0 B JS），配合 maxHeight 控制滚动视口。
:::

## Props

| 名称              | 类型      | 默认值  | 说明                                                                                                              |
| :---------------- | :-------- | :------ | :---------------------------------------------------------------------------------------------------------------- |
| `title`           | `string`  | `''`    | 顶部文件名或代码片段标题                                                                                          |
| `label`           | `string`  | `''`    | 标题前的功能标签（如 `'类型签名'`）                                                                               |
| `lang`            | `string`  | `'vue'` | 顶栏语言标识（传入与 `lang` 不同的 `title` 时作为辅助后缀显示；无 `title` 或与 `title` 同名时自动去重）           |
| `code`            | `string`  | `''`    | 原始源码文本（未传 `highlightedHtml` 时的纯文本兜底；一键复制直接读取已渲染 `<code>` DOM 文本，零重复脚本序列化） |
| `highlightedHtml` | `string`  | `''`    | Shiki 预渲染的双主题高亮 HTML 字符串                                                                              |
| `showHeader`      | `boolean` | `true`  | 是否显示顶部标题与复制按钮条                                                                                      |
| `lineNumbers`     | `boolean` | `false` | 是否启用纯 CSS 计数行号（针对 Shiki `.line` 行节点）                                                              |
| `maxHeight`       | `string`  | `''`    | 代码区最大高度（如 `'360px'`），超出时启用双向滚动                                                                |
| `copyable`        | `boolean` | `true`  | 是否显示复制按钮（设为 `false` 且无交互时可剪枝 JS）                                                              |
