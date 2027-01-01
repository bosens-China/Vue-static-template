---
title: Grid
tier: 0 B JS
summary: Zero-JS responsive CSS Grid container with multi-breakpoint columns and auto-fit sizing to avoid horizontal overflow.
---

Drives multi-column layouts using CSS variables and standard breakpoints (`<= 1024px` / `<= 640px`, matching Tailwind and UnoCSS) with 0 B JS. Every track uses `minmax(0, 1fr)` so long content never overflows the viewport.

## Examples

:::demo grid-responsive
title: Responsive Breakpoint Column Controls
description: Set exact column counts via cols / smCols / mdCols / lgCols so desktop 3-column grids stack cleanly on tablet and mobile.
:::

:::demo grid-autofit
title: Auto-Fit Minimum Column Width
description: Pass minWidth (such as '220px') to wrap columns automatically using min(100%, minWidth) with zero narrow-screen overflow.
:::

## Props

| Name       | Type                                             | Default     | Description                                                          |
| :--------- | :----------------------------------------------- | :---------- | :------------------------------------------------------------------- |
| `cols`     | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `3`         | Base column count                                                    |
| `smCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | Mobile (`<= 640px`) column count (defaults to `1`)                   |
| `mdCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | Tablet (`<= 1024px`) column count (capped at `2` by default)         |
| `lgCols`   | `1 \| 2 \| 3 \| 4 \| 5 \| 6`                     | `undefined` | Desktop (`> 1024px`) column count (inherits `cols`)                  |
| `minWidth` | `string`                                         | `''`        | Enables `auto-fit` mode with minimum track width (such as `'260px'`) |
| `gap`      | `'none' \| 'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'`      | Grid row and column gap preset                                       |
| `align`    | `'stretch' \| 'start' \| 'center' \| 'end'`      | `'stretch'` | Cross-axis item alignment                                            |

## Slots

| Slot       | Description |
| :--------- | :---------- |
| `#default` | Grid items  |

## CSS Tokens

| Token           | Default                    | Description                |
| :-------------- | :------------------------- | :------------------------- |
| `--lu-grid-gap` | `var(--ui-space-md, 12px)` | Overrides unified grid gap |
