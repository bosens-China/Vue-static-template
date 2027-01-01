---
title: Breadcrumb
tier: 0 B JS
summary: Semantic navigation trail with custom separators and aria-current="page" on the final item.
---

Displays the current page location within the site hierarchy using semantic `<nav><ol><li>` markup, automatically marking the final item with `aria-current="page"` (0 B JS).

## Examples

:::demo breadcrumb-basic
title: Standard Hierarchy & Custom Separators
description: The final item renders without a link and carries aria-current="page", supporting slash or chevron separators.
:::

## Props

| Name        | Type                          | Default        | Description                                        |
| :---------- | :---------------------------- | :------------- | :------------------------------------------------- |
| `items`     | `readonly LuBreadcrumbItem[]` | `[]`           | Array of trail items (`label` and optional `href`) |
| `separator` | `string`                      | `'/'`          | Separator character between items                  |
| `ariaLabel` | `string`                      | `'Breadcrumb'` | Accessible label on the outer `<nav>`              |
