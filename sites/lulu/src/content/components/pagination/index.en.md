---
title: Pagination
tier: Interactive
summary: 'Standalone pagination control with automatic clamping, ellipsis ranges, page-size control, and total count.'
---

Standalone pagination control for card grids, search feeds, and long lists, automatically clamping out-of-bounds pages and collapsing middle ranges with ellipsis. For tables, you can also enable built-in pagination directly on `LuTable`; for sequential article links, use the 0 B JS [LuPager](./lu-pager.html).

## Code Demos

:::demo pagination-interactive
title: Full Pagination, Ellipsis Ranges, and Three Sizes
description: Click page numbers or previous/next buttons to recalculate the visible page window across sm, md, and lg sizes.
:::

## Props

| Name           | Type                   | Default     | Description                                                                       |
| :------------- | :--------------------- | :---------- | :-------------------------------------------------------------------------------- |
| `total`        | `number`               | `120`       | Total item count (reactively recomputes page count and clamps out-of-range pages) |
| `pageSize`     | `number`               | `10`        | Items per page (supports reactive updates)                                        |
| `modelValue`   | `number`               | `undefined` | Controlled active page (1-indexed, supports `v-model`)                            |
| `currentPage`  | `number`               | `1`         | Uncontrolled initial active page (1-indexed)                                      |
| `siblingCount` | `number`               | `1`         | Number of adjacent pages shown on each side of the current page                   |
| `size`         | `'sm' \| 'md' \| 'lg'` | `'md'`      | Button size preset                                                                |

## Events

| Event                | Payload                  | Description                                          |
| :------------------- | :----------------------- | :--------------------------------------------------- |
| `@update:modelValue` | `(page: number) => void` | Emitted synchronously on page change (for `v-model`) |
| `@change`            | `(page: number) => void` | Emitted when the active page changes                 |

## CSS Tokens

| Token                       | Default                 | Description                                          |
| :-------------------------- | :---------------------- | :--------------------------------------------------- |
| `--lu-pagination-item-size` | `34px`                  | Minimum width and height (`sm` `28px` / `lg` `40px`) |
| `--lu-pagination-radius`    | `var(--ui-radius, 6px)` | Border radius of page buttons                        |
