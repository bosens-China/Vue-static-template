---
title: Tooltip
tier: 0 B JS
usageCode: '<LuTips content="Shown on hover or keyboard focus" placement="top"><LuButton size="sm">Hover me</LuButton></LuTips>'
summary: 'Pure CSS hover and focus-visible tooltip in four placements with zero JavaScript runtime.'
---

Suited for icon button labels, abbreviation expansions, and brief metric notes with zero JavaScript runtime overhead. When an overlay needs links, forms, or action buttons, use `LuPopover` or `LuDialog` instead.

## Code Demos

:::demo tips-placements
title: Four-Placement Pure CSS Tooltips
description: Appears on hover or keyboard focus without any JavaScript event listeners.
:::

## Props

| Name        | Type                                     | Default | Description                                                                                                                               |
| :---------- | :--------------------------------------- | :------ | :---------------------------------------------------------------------------------------------------------------------------------------- |
| `content`   | `string`                                 | `—`     | Tooltip text (required)                                                                                                                   |
| `placement` | `'top' \| 'bottom' \| 'left' \| 'right'` | `'top'` | Tooltip placement relative to trigger                                                                                                     |
| `focusable` | `boolean`                                | `false` | Add `tabindex="0"` to the wrapper; keep `false` around `<LuButton>` / `<a>` to avoid double Tab stops, set `true` for plain text or icons |

## Slots

| Slot       | Description                              |
| :--------- | :--------------------------------------- |
| `#default` | Target element that triggers the tooltip |
