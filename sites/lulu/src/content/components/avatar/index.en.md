---
title: Avatar
tier: 0 B JS
summary: Zero-runtime user avatar with image, smart initials fallback, built-in icon, circle/square shapes, and status dot.
---

Used in user profiles, comment lists, and collaborator badges. When `src` is omitted, initials are automatically derived from `name` (or rendered with a built-in static icon fallback) with 0 B JS.

## Examples

:::demo avatar-basic
title: Size Scale, Initials Fallback, Icons & Avatar Group
description: Supports xs, sm, md, lg, and xl presets or custom pixel values, with built-in online, busy, away, and offline status dots.
:::

## Props

| Name      | Type                                                           | Default     | Description                                                   |
| :-------- | :------------------------------------------------------------- | :---------- | :------------------------------------------------------------ |
| `src`     | `string`                                                       | `''`        | Avatar image URL                                              |
| `alt`     | `string`                                                       | `''`        | Image alt text (falls back to `name`)                         |
| `name`    | `string`                                                       | `''`        | User name used to generate initials when no image is provided |
| `icon`    | `LuIconName`                                                   | `undefined` | Icon-mode avatar using an inline SVG                          |
| `size`    | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl' \| number`               | `'md'`      | Avatar size preset or pixel value                             |
| `shape`   | `'circle' \| 'square'`                                         | `'circle'`  | Circular or rounded-square shape                              |
| `variant` | `'default' \| 'primary' \| 'success' \| 'warning' \| 'danger'` | `'default'` | Semantic background tone for text or icon avatars             |
| `status`  | `'online' \| 'busy' \| 'away' \| 'offline'`                    | `undefined` | Status indicator dot at the bottom-right corner               |

## Slots

| Slot       | Description                                        |
| :--------- | :------------------------------------------------- |
| `#default` | Custom inner text (such as `+5`) or custom graphic |

## CSS Tokens

| Token                | Default                                                  | Description          |
| :------------------- | :------------------------------------------------------- | :------------------- |
| `--lu-avatar-radius` | `50%` (`calc(var(--ui-radius, 6px) + 2px)` for `square`) | Avatar border radius |
