---
name: LuTable
slug: lu-table
title: 数据表格
category: 数据与营销
order: 36
tier: 细粒度交互 JS
importPath: '@vue-static-template/lulu/LuTable.vue'
usageCode: '<LuTable :columns="cols" :rows="rows" :pagination="true" :page-size="4" />'
summary: '现代融合型数据表格：原生集成加载遮罩、空态骨架屏、顶部工具栏与内置分页器，告别手动拼装表格与分页。'
---

静态表格仅需传入 `columns` 与 `rows` 即可零 JS 渲染；支持通过 `#cell-<key>` 作用域插槽自定义任意列单元格（如渲染 `<LuTag>` 状态徽标）；数据量较大时开启 `pagination` 与 `page-size` 获得内置分页，请求期间通过 `loading` 展示半透明遮罩或骨架屏。

## 代码演示

:::demo fused-pagination
title: 融合内置分页与列级作用域插槽
description: 开启 pagination 自动按 page-size 分页并输出统计范围，同时通过 #cell-status 作用域插槽将状态列渲染为 LuTag。
:::

:::demo loading-empty
title: 融合加载态遮罩与空数据兜底
description: loading=true 且存在数据时渲染半透明磨砂旋转遮罩；无数据时渲染空态提示。
:::

## Props

| 名称          | 类型                                          | 默认值              | 说明                                       |
| :------------ | :-------------------------------------------- | :------------------ | :----------------------------------------- |
| `columns`     | `readonly LuTableColumn[]`                    | `[]`                | 表头列定义数组                             |
| `rows`        | `readonly Record<string, string \| number>[]` | `[]`                | 表格行数据数组                             |
| `striped`     | `boolean`                                     | `true`              | 是否启用隔行斑马纹                         |
| `bordered`    | `boolean`                                     | `false`             | 是否显示单元格纵向边框线                   |
| `compact`     | `boolean`                                     | `false`             | 是否启用紧凑行高与内边距                   |
| `loading`     | `boolean`                                     | `false`             | 是否显示加载遮罩层（无数据时切换为骨架屏） |
| `loadingText` | `string`                                      | `'正在加载数据...'` | 加载遮罩层提示文案                         |
| `pagination`  | `boolean`                                     | `false`             | 是否开启表格内置分页器                     |
| `pageSize`    | `number`                                      | `5`                 | 内置分页每页展示条数                       |
| `defaultPage` | `number`                                      | `1`                 | 内置分页初始页码                           |
| `total`       | `number`                                      | `undefined`         | 数据总条数（不传时默认取 `rows.length`）   |
| `emptyText`   | `string`                                      | `'暂无匹配数据'`    | 空数据状态下的提示文案                     |
| `caption`     | `string`                                      | `''`                | 语义化表格标题（`<caption>`）              |

## Events

| 事件名        | 参数                     | 说明                     |
| :------------ | :----------------------- | :----------------------- |
| `@pageChange` | `(page: number) => void` | 内置分页器切换页码时触发 |

## Slots

| 插槽名        | 说明                                                                    |
| :------------ | :---------------------------------------------------------------------- |
| `#toolbar`    | 表格顶部工具栏区域                                                      |
| `#cell-<key>` | 列级单元格作用域插槽，接收 `{ row, value, column }`，支持分页与静态模式 |
| `#tbody`      | 自定义完整 `<tbody>` 内容                                               |
| `#body`       | 自定义表体行内容                                                        |
| `#empty`      | 自定义空数据状态视图                                                    |

## CSS Tokens

| Token                     | 默认值                     | 说明                                          |
| :------------------------ | :------------------------- | :-------------------------------------------- |
| `--lu-table-radius`       | `var(--ui-radius, 4px)`    | 表格外框圆角                                  |
| `--lu-table-cell-padding` | `11px 14px`                | 单元格内边距（`compact` 模式默认 `8px 12px`） |
| `--lu-table-header-bg`    | `var(--ui-light, #f7f9fa)` | 表头背景色                                    |
