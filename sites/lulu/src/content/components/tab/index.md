---
name: LuTab
slug: lu-tab
title: 选项卡
category: 导航
order: 17
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuTab.vue'
usageCode: '<LuTab v-model="activeTab" :items="[{ key: ''a'', label: ''概览'' }, { key: ''b'', label: ''配置'' }]" variant="line"><template #a>概览内容</template><template #b>配置内容</template></LuTab>'
summary: '现代 items 数组 API 选项卡，支持无限数量动态插槽、标准 v-model 双向绑定、line / card / pill 风格与键盘导航。'
---

通过 `items` 数组声明任意数量页签与禁用状态，按页签 `key` 通过 `#<item.key>` 具名插槽承接对应面板内容（同时向下兼容 `#panel1`..`#panelN` 顺序插槽），支持标准 Vue 3 `v-model` 双向绑定，并自动维护 `aria-controls` / `aria-labelledby` 关联与键盘焦点切换。

## 代码演示

:::demo line-disabled
title: 标准下划线风格、动态插槽与 v-model 双向绑定
description: 支持按 item.key 绑定任意数量面板插槽、父子 v-model 响应式同步，以及方向键自动跳过禁用页签。
:::

:::demo card-pill
title: 分段胶囊（pill）变体
description: 适合数据面板与工具栏视图切换。
:::

## Props

| 名称            | 类型                         | 默认值   | 说明                                                                                            |
| :-------------- | :--------------------------- | :------- | :---------------------------------------------------------------------------------------------- |
| `items`         | `readonly LuTabItem[]`       | 默认两项 | 选项卡配置数组（未传时默认 `[{ key: 'tab1', label: '概览' }, { key: 'tab2', label: '配置' }]`） |
| `modelValue`    | `string`                     | `''`     | 受控激活页签 `key`（支持标准 `v-model` 双向绑定）                                               |
| `defaultActive` | `string`                     | `''`     | 非受控默认激活页签 `key`（为空时默认选中首项）                                                  |
| `variant`       | `'line' \| 'card' \| 'pill'` | `'line'` | 视觉风格（下划线、卡片或分段胶囊）                                                              |

## Events

| 事件名               | 参数                    | 说明                                     |
| :------------------- | :---------------------- | :--------------------------------------- |
| `@update:modelValue` | `(key: string) => void` | 切换激活页签时同步派发（用于 `v-model`） |
| `@change`            | `(key: string) => void` | 切换激活页签时触发                       |

## Slots

| 插槽名        | 说明                                                             |
| :------------ | :--------------------------------------------------------------- |
| `#<item.key>` | 对应 `item.key` 页签的面板内容（支持任意数量，推荐）             |
| `#panel<N>`   | 向下兼容按 1-based 序号命名的面板内容（如 `#panel1`、`#panel2`） |
