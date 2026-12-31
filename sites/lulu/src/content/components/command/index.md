---
name: LuCommand
slug: lu-command
title: 命令搜索面板
category: 导航
order: 19
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuCommand.vue'
usageCode: '<LuCommand :items="searchItems" trigger-label="搜索组件..." shortcut-key="K" />'
summary: '主流文档站 ⌘K 全局命令检索弹窗：基于原生 <dialog> Top Layer，具备 combobox / aria-activedescendant 无障碍语义与多实例快捷键防冲突机制。'
---

基于原生 `<dialog>` Top Layer 构建的 `⌘K` / `Ctrl+K` 全局检索与命令面板，支持静态 `items` 或 `indexUrl` 首次打开异步加载 JSON 索引、分组过滤、键盘上下导航、任意输入态下按 `Escape` 确定关闭弹窗、`combobox` 无障碍属性及移动端（`<= 640px`）自动收起文案与快捷键徽标为纯图标按钮。

## 代码演示

:::demo palette
title: ⌘K 命令面板交互演示
description: 点击下方触发按钮（或直接按 Ctrl+K / ⌘K）打开搜索弹窗，支持中英文关键词检索与键盘上下导航。
:::

## Props

| 名称                   | 类型                       | 默认值                                | 说明                                                                                                                              |
| :--------------------- | :------------------------- | :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------- |
| `open`                 | `boolean`                  | `undefined`                           | 受控展开状态（支持 `v-model:open`；未传入时为非受控模式）                                                                         |
| `showTrigger`          | `boolean`                  | `true`                                | 是否渲染内置触发按钮（设为 `false` 时配合 `v-model:open` 或全局快捷键打开）                                                       |
| `triggerVariant`       | `'default' \| 'ghost'`     | `'default'`                           | 触发按钮视觉风格；`'ghost'` 渲染无边框透明触发器（悬停轻背景）                                                                    |
| `items`                | `readonly LuCommandItem[]` | `[]`                                  | 静态检索条目数组（`id`、`title`、`subtitle?`、`group`、`href?`、`keywords?`）                                                     |
| `indexUrl`             | `string`                   | `''`                                  | 异步搜索索引 JSON 地址（首次打开弹窗时按需 `fetch` 并缓存，支持返回 `LuCommandItem[]` 或 `{ items: LuCommandItem[] }`）           |
| `hrefPrefix`           | `string`                   | `''`                                  | 相对链接跳转前缀（如传入布局 `rootPrefix`，自动将远程索引中的 `./docs/*` 等站点相对路径解析为当前路由层级对应的 `./` 或 `../`）   |
| `triggerLabel`         | `string`                   | `'搜索组件...'`                       | 触发按钮文案（`<= 640px` 窄屏与快捷键徽标一并隐藏）                                                                               |
| `triggerAriaLabel`     | `string`                   | `'打开全局搜索'`                      | 触发按钮的无障碍标签 `aria-label`                                                                                                 |
| `dialogLabel`          | `string`                   | `'站内搜索'`                          | 弹窗 `<dialog>` 的无障碍标签 `aria-label`                                                                                         |
| `inputAriaLabel`       | `string`                   | `'搜索内容'`                          | 搜索输入框的 `aria-label`                                                                                                         |
| `placeholder`          | `string`                   | `'输入组件名、中文名或场景关键词...'` | 输入框占位文案                                                                                                                    |
| `shortcut`             | `string`                   | `undefined`                           | 触发按钮右侧展示的快捷键角标文本（优先级高于 `shortcutKey`；未传时根据 `shortcutKey` 自动派生大写的 `⌘<KEY>`，均未传时为 `'⌘K'`） |
| `shortcutKey`          | `string`                   | `undefined`                           | 全局 `⌘` / `Ctrl` + 按键快捷键（未传时默认监听 `'k'`；传空字符串 `''` 可关闭全局监听并隐藏默认角标）                              |
| `emptyText`            | `string`                   | `'没有找到匹配的组件或内容'`          | 无命中结果时的空态提示文案                                                                                                        |
| `loadingText`          | `string`                   | `'正在加载搜索索引...'`               | `indexUrl` 异步加载中的提示文案                                                                                                   |
| `enableGlobalShortcut` | `boolean`                  | `true`                                | 是否注册全局快捷键监听（其他 `<dialog>` 打开时自动避让）                                                                          |

## Events

| 事件名         | 参数                            | 说明                                                     |
| :------------- | :------------------------------ | :------------------------------------------------------- |
| `@update:open` | `(open: boolean) => void`       | 命令面板展开状态变化时触发（供 `v-model:open` 双向同步） |
| `@select`      | `(item: LuCommandItem) => void` | 选中条目时触发（条目未提供 `href` 时仅派发事件）         |

## CSS Tokens

| Token                           | 默认值                       | 说明                     |
| :------------------------------ | :--------------------------- | :----------------------- |
| `--lu-cmd-trigger-bg`           | `var(--ui-light, #f7f9fa)`   | 触发按钮默认背景色       |
| `--lu-cmd-trigger-border`       | `var(--ui-border, #d0d0d5)`  | 触发按钮默认边框色       |
| `--lu-cmd-trigger-color`        | `var(--ui-gray, #767f90)`    | 触发按钮默认文本与图标色 |
| `--lu-cmd-trigger-hover-bg`     | `var(--lu-cmd-trigger-bg)`   | 触发按钮悬停背景色       |
| `--lu-cmd-trigger-hover-border` | `var(--ui-blue, #2a80eb)`    | 触发按钮悬停边框色       |
| `--lu-cmd-trigger-hover-color`  | `var(--ui-heading, #1e2433)` | 触发按钮悬停文本与图标色 |
