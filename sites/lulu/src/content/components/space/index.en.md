---
title: Space
tier: 0 B JS
usageCode: '<LuSpace size="md"><LuButton variant="primary">Confirm</LuButton><LuButton>Cancel</LuButton></LuSpace>'
summary: 'Zero-JS horizontal/vertical spacing wrapper replacing boilerplate flex + gap rules and inheriting LuConfigProvider spacing.'
---

Unified spacing container for button groups, form rows, toolbars, and vertical card stacks. When `size` is omitted, it inherits `--ui-space`, allowing an outer `LuConfigProvider` (`space` or `size`) to adjust spacing density globally.

## Code Demos

:::demo space-directions
title: Horizontal/Vertical Presets and Space-Between Toolbar
description: Supports xs (4px), sm (8px), md (12px), lg (18px), xl (24px) presets or any CSS length, plus justify="between" for toolbars.
:::

:::demo space-config-cascade
title: Cascading Global Spacing from LuConfigProvider
description: Omitting size lets LuSpace respond directly to an ancestor LuConfigProvider space or density setting with 0 B JS.
:::

## Props

| Name        | Type                                                       | Default        | Description                                                                    |
| :---------- | :--------------------------------------------------------- | :------------- | :----------------------------------------------------------------------------- |
| `direction` | `'horizontal' \| 'vertical'`                               | `'horizontal'` | Flex layout direction                                                          |
| `size`      | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| number \| string` | `undefined`    | Gap size; inherits global `--ui-space` when omitted                            |
| `align`     | `'start' \| 'center' \| 'end' \| 'stretch' \| 'baseline'`  | `undefined`    | Cross-axis alignment (defaults to `'center'` horizontal, `'stretch'` vertical) |
| `justify`   | `'start' \| 'center' \| 'end' \| 'between' \| 'around'`    | `'start'`      | Main-axis alignment                                                            |
| `wrap`      | `boolean`                                                  | `undefined`    | Wrap items (defaults to `true` horizontal, `false` vertical)                   |
| `block`     | `boolean`                                                  | `undefined`    | Render with `width: 100%` (defaults to `false` horizontal, `true` vertical)    |

## Slots

| Slot       | Description                    |
| :--------- | :----------------------------- |
| `#default` | Child elements to space evenly |
