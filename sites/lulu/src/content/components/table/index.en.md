---
title: Table
tier: Interactive
summary: 'Integrated data table with loading overlay, empty skeleton, toolbar header, and built-in pagination.'
---

Static tables render at 0 B JS with just `columns` and `rows`. Use `#cell-<key>` scoped slots to customize any cell (such as rendering `<LuTag>` status badges), enable `pagination` with `page-size` for built-in paging, and toggle `loading` for a frosted spinner overlay or empty skeleton.

## Code Demos

:::demo fused-pagination
title: Built-in Pagination and Scoped Column Slots
description: Enabling pagination slices rows by page-size and prints range summaries while #cell-status renders LuTag badges.
:::

:::demo loading-empty
title: Loading Overlay and Empty Fallback State
description: Renders a frosted spinner overlay when loading=true with rows, or an empty state view when no rows match.
:::

## Props

| Name          | Type                                          | Default              | Description                                                 |
| :------------ | :-------------------------------------------- | :------------------- | :---------------------------------------------------------- |
| `columns`     | `readonly LuTableColumn[]`                    | `[]`                 | Column definitions                                          |
| `rows`        | `readonly Record<string, string \| number>[]` | `[]`                 | Table row records                                           |
| `striped`     | `boolean`                                     | `true`               | Enable alternating zebra row striping                       |
| `bordered`    | `boolean`                                     | `false`              | Show vertical cell borders                                  |
| `compact`     | `boolean`                                     | `false`              | Enable compact row height and padding                       |
| `loading`     | `boolean`                                     | `false`              | Show loading overlay (or skeleton when `rows` is empty)     |
| `loadingText` | `string`                                      | `'Loading data...'`  | Text displayed in the loading overlay                       |
| `pagination`  | `boolean`                                     | `false`              | Enable built-in pagination footer                           |
| `pageSize`    | `number`                                      | `5`                  | Rows per page in built-in pagination                        |
| `defaultPage` | `number`                                      | `1`                  | Initial page in built-in pagination                         |
| `total`       | `number`                                      | `undefined`          | Total record count (defaults to `rows.length` when omitted) |
| `emptyText`   | `string`                                      | `'No matching data'` | Fallback message shown when empty                           |
| `caption`     | `string`                                      | `''`                 | Semantic `<caption>` table title                            |

## Events

| Event         | Payload                  | Description                                      |
| :------------ | :----------------------- | :----------------------------------------------- |
| `@pageChange` | `(page: number) => void` | Emitted when the built-in paginator changes page |

## Slots

| Slot          | Description                                                                          |
| :------------ | :----------------------------------------------------------------------------------- |
| `#toolbar`    | Top toolbar region above the table                                                   |
| `#cell-<key>` | Column scoped slot receiving `{ row, value, column }` in both paged and static modes |
| `#tbody`      | Custom full `<tbody>` markup                                                         |
| `#body`       | Custom table body rows                                                               |
| `#empty`      | Custom empty state view                                                              |

## CSS Tokens

| Token                     | Default                    | Description                                          |
| :------------------------ | :------------------------- | :--------------------------------------------------- |
| `--lu-table-radius`       | `var(--ui-radius, 6px)`    | Outer table border radius                            |
| `--lu-table-cell-padding` | `11px 14px`                | Cell padding (`compact` mode defaults to `8px 12px`) |
| `--lu-table-header-bg`    | `var(--ui-light, #f7f9fa)` | Table header background color                        |
