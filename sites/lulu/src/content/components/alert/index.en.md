---
title: Alert
tier: 0 B JS
summary: Thin-bordered semantic banner supporting info, success, warning, and danger states with icons and trailing actions.
---

Used for page-top announcements, form section callouts, and key notices, pairing semantic icons with clear titles (0 B JS).

## Examples

:::demo tones
title: Four Semantic Tones & Action Slot
description: Automatically matches info, check-circle, alert-triangle, and alert-circle icons on both light and dark canvases.
:::

## Props

| Name          | Type                                           | Default  | Description                                               |
| :------------ | :--------------------------------------------- | :------- | :-------------------------------------------------------- |
| `variant`     | `'info' \| 'success' \| 'warning' \| 'danger'` | `'info'` | Semantic tone and icon type                               |
| `title`       | `string`                                       | `''`     | Alert heading text                                        |
| `description` | `string`                                       | `''`     | Short description text (shown when `#default` is omitted) |
| `showIcon`    | `boolean`                                      | `true`   | Whether to display the leading semantic icon              |

## Slots

| Slot       | Description                                              |
| :--------- | :------------------------------------------------------- |
| `#default` | Alert body content (takes precedence over `description`) |
| `#actions` | Trailing action area on the right                        |

## CSS Tokens

| Token                | Default                             | Description                |
| :------------------- | :---------------------------------- | :------------------------- |
| `--lu-alert-radius`  | `calc(var(--ui-radius, 6px) + 2px)` | Alert banner border radius |
| `--lu-alert-padding` | `14px 16px`                         | Alert banner inner padding |
