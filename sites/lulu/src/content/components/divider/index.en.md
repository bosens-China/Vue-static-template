---
title: Divider
tier: 0 B JS
summary: Pure CSS divider supporting horizontal/vertical orientation, solid/dashed/dotted lines, and aligned text labels.
---

Separates content sections or inline actions with horizontal/vertical orientation, multiple line styles, and embedded text labels (0 B JS).

## Examples

:::demo divider-basic
title: Horizontal Dividers, Text Alignment & Vertical Inline Separators
description: Supports solid, dashed, and dotted lines; set orientation="vertical" for inline action or text separators.
:::

## Props

| Name          | Type                              | Default        | Description                                       |
| :------------ | :-------------------------------- | :------------- | :------------------------------------------------ |
| `orientation` | `'horizontal' \| 'vertical'`      | `'horizontal'` | Divider orientation                               |
| `variant`     | `'solid' \| 'dashed' \| 'dotted'` | `'solid'`      | Border line style                                 |
| `align`       | `'left' \| 'center' \| 'right'`   | `'center'`     | Label alignment along horizontal dividers         |
| `label`       | `string`                          | `''`           | Embedded label text (or pass via `#default` slot) |
| `spacing`     | `'sm' \| 'md' \| 'lg'`            | `'md'`         | Vertical or horizontal margin preset              |

## Slots

| Slot       | Description                   |
| :--------- | :---------------------------- |
| `#default` | Custom embedded label content |
