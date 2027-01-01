---
title: Tag
tier: 0 B JS
summary: 'Restrained semantic status and category badge supporting subtle, outline, and solid surfaces with optional icons.'
---

Ideal for table status cells, attribute categories, and filter chips, supporting `subtle`, `outline`, and `solid` surface hierarchies alongside optional leading semantic icons.

## Code Demos

:::demo appearances
title: Semantic Variants and Three Surface Levels
description: Choose color via variant and surface emphasis via subtle, outline, or solid appearance.
:::

:::demo sizes-icons
title: Compact Size and Leading Icons
description: Pair with the icon prop in tables and lists to communicate status clearly beyond color alone.
:::

## Props

| Name         | Type                                                           | Default     | Description                |
| :----------- | :------------------------------------------------------------- | :---------- | :------------------------- |
| `variant`    | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | Semantic color variant     |
| `appearance` | `'subtle' \| 'outline' \| 'solid'`                             | `'subtle'`  | Surface treatment          |
| `size`       | `'sm' \| 'md'`                                                 | `'md'`      | Height and padding preset  |
| `icon`       | `LuIconName`                                                   | `undefined` | Optional leading icon name |

## Slots

| Slot       | Description       |
| :--------- | :---------------- |
| `#default` | Tag label content |

## CSS Tokens

| Token             | Default                 | Description                               |
| :---------------- | :---------------------- | :---------------------------------------- |
| `--lu-tag-radius` | `var(--ui-radius, 6px)` | Tag border radius                         |
| `--lu-tag-height` | `26px`                  | Tag height (`sm` size defaults to `22px`) |
