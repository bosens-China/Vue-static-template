---
title: Badge
tier: 0 B JS
summary: Zero-runtime count and dot badge with max capping (99+), attachment positioning, and standalone inline mode.
---

Used on buttons, avatars, and navigation items to indicate unread counts or status alerts. When the default slot is omitted, CSS `:empty +` switches it automatically into a standalone inline badge (0 B JS).

## Examples

:::demo badge-basic
title: Attached Badges, Max Cap, Status Dot & Standalone Mode
description: Attaches cleanly to buttons or avatars and caps numbers past max (99+); renders inline automatically when no children are passed.
:::

## Props

| Name       | Type                                                           | Default     | Description                                                     |
| :--------- | :------------------------------------------------------------- | :---------- | :-------------------------------------------------------------- |
| `count`    | `number`                                                       | `undefined` | Numeric value displayed; renders `${max}+` when exceeding `max` |
| `text`     | `string`                                                       | `''`        | Custom short text label (takes precedence over `count`)         |
| `max`      | `number`                                                       | `99`        | Maximum numeric cap                                             |
| `dot`      | `boolean`                                                      | `false`     | Show a compact status dot without numbers                       |
| `showZero` | `boolean`                                                      | `false`     | Whether to display the badge when `count` is `0`                |
| `hidden`   | `boolean`                                                      | `false`     | Whether to hide the badge                                       |
| `variant`  | `'danger' \| 'primary' \| 'success' \| 'warning' \| 'default'` | `'danger'`  | Semantic background tone                                        |
| `offsetX`  | `number`                                                       | `0`         | Horizontal position adjustment (`px`)                           |
| `offsetY`  | `number`                                                       | `0`         | Vertical position adjustment (`px`)                             |

## Slots

| Slot       | Description                                                                     |
| :--------- | :------------------------------------------------------------------------------ |
| `#default` | Target element to attach to (renders as a standalone inline badge when omitted) |

## CSS Tokens

| Token               | Default | Description                    |
| :------------------ | :------ | :----------------------------- |
| `--lu-badge-height` | `18px`  | Badge height and minimum width |
