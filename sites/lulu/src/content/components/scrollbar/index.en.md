---
title: Scrollbar
tier: 0 B JS
usageCode: '<LuScrollbar height="240px" size="thin"><div>Scrollable list</div></LuScrollbar>'
summary: 'Zero-JS slim scrollbar wrapper adapting to light and dark tokens while preserving native wheel and touch inertia.'
---

Scrollable container styled with native `scrollbar-width`, `scrollbar-color`, and `::-webkit-scrollbar` pseudo-elements. Uses zero runtime JavaScript, preserves native wheel and touch inertia, and adapts automatically to light and dark themes.

## Code Demos

:::demo scrollbar-basic
title: Vertical Scroll, Hover Reveal, and Always-Visible Mode
description: Smoothly reveals the thumb on hover or focus by default; pass always to keep it visible, with thin and md widths.
:::

:::demo scrollbar-horizontal
title: Horizontal Scrollbar (axis="x")
description: Suited for horizontal card strips, tag bars, or wide tables while preventing unwanted vertical overflow.
:::

## Props

| Name         | Type                                     | Default     | Description                                                                    |
| :----------- | :--------------------------------------- | :---------- | :----------------------------------------------------------------------------- |
| `height`     | `string`                                 | `''`        | Fixed container height (e.g. `'240px'`, `'100%'`)                              |
| `maxHeight`  | `string`                                 | `''`        | Maximum height (scrolls once content overflows)                                |
| `axis`       | `'y' \| 'x' \| 'both'`                   | `'y'`       | Allowed scroll axes                                                            |
| `size`       | `'thin' \| 'md'`                         | `'thin'`    | Thumb thickness (`thin` follows `--ui-scrollbar-size` at `6px`; `md` is `8px`) |
| `always`     | `boolean`                                | `false`     | Always show scrollbar thumb (defaults to hover/focus reveal)                   |
| `overscroll` | `'auto' \| 'contain'`                    | `'contain'` | Prevent scroll chaining to ancestor pages at bounds                            |
| `tag`        | `'div' \| 'nav' \| 'section' \| 'aside'` | `'div'`     | Semantic container HTML tag                                                    |
| `ariaLabel`  | `string`                                 | `''`        | Accessible region label for `nav`, `section`, or `aside`                       |

## Slots

| Slot       | Description                         |
| :--------- | :---------------------------------- |
| `#default` | Content inside the scroll container |
