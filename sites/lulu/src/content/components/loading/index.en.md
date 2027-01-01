---
title: Loading
tier: 0 B JS
usageCode: '<LuLoading :overlay="true" label="Building static output..."><p>Content area</p></LuLoading>'
summary: 'Pure CSS spinner and optional container overlay in three sizes with accessible role="status" announcements.'
---

Pure CSS spinning arc indicator with accessible `role="status"` semantics. Use the default inline mode for inline async feedback, enable `overlay` for scoped container refreshes, or pass `loading` directly to `LuTable` (0 B JS).

## Code Demos

:::demo inline
title: Inline Spinners and Size Presets
description: Supports sm, md, and lg ring diameters with optional primary brand color or neutral gray styling.
:::

:::demo overlay
title: Scoped Container Overlay
description: Enabling overlay covers the default slot region with a translucent frosted backdrop without manual positioning.
:::

## Props

| Name      | Type                   | Default        | Description                                            |
| :-------- | :--------------------- | :------------- | :----------------------------------------------------- |
| `size`    | `'sm' \| 'md' \| 'lg'` | `'md'`         | Spinner ring diameter preset                           |
| `label`   | `string`               | `'Loading...'` | Accessible status text                                 |
| `loading` | `boolean`              | `true`         | Controls visibility of the spinner and overlay         |
| `overlay` | `boolean`              | `false`        | Covers default slot content with a translucent overlay |
| `primary` | `boolean`              | `true`         | Colors the spinner using `--ui-blue`                   |

## Slots

| Slot       | Description                              |
| :--------- | :--------------------------------------- |
| `#default` | Content covered when `overlay` is `true` |
