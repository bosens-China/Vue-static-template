---
title: Card
tier: 0 B JS
summary: Single-layer bordered container with cover media, icon/badge, full-card link, header actions, four paddings, and footer slot.
---

Houses grouped content, form sections, blog cover cards, and feature entry tiles with thin borders, auto-collapsing cover media, full-card links, and hover feedback (0 B JS).

## Examples

:::demo card-basic
title: Standard Card & Header Extra Slot
description: Configure header text via title / subtitle and place secondary metadata or actions in #extra and #footer.
:::

:::demo hoverable-borderless
title: Hoverable & Borderless Variants
description: Ideal for clickable index cards (hoverable) or subtle surface panels (bordered=false).
:::

:::demo card-cover-link
title: Cover Media, Icon Badge & Full-Card Link
description: Render edge-to-edge top cover media via #cover and combine icon, badge, and href for blog or feature cards.
:::

## Props

| Name        | Type                                         | Default     | Description                                                                    |
| :---------- | :------------------------------------------- | :---------- | :----------------------------------------------------------------------------- |
| `title`     | `string`                                     | `''`        | Card heading                                                                   |
| `subtitle`  | `string`                                     | `''`        | Card subtitle                                                                  |
| `padding`   | `'none' \| 'sm' \| 'md' \| 'lg'`             | `'md'`      | Body padding preset                                                            |
| `bordered`  | `boolean`                                    | `true`      | Whether to render the `1px` thin border                                        |
| `hoverable` | `boolean`                                    | `false`     | Enables accent border and soft elevation on hover                              |
| `href`      | `string`                                     | `''`        | Renders the entire card as a clickable `<a>` link when set                     |
| `target`    | `'_self' \| '_blank' \| '_parent' \| '_top'` | `''`        | Link target (omitted when empty; applies only with `href`)                     |
| `rel`       | `string`                                     | `''`        | Link `rel` attribute (defaults to `noopener noreferrer` for `target="_blank"`) |
| `icon`      | `LuIconName`                                 | `undefined` | Built-in `LuIcon` name displayed beside the title                              |
| `badge`     | `string`                                     | `''`        | Top-right badge text (overridden by `#extra`)                                  |

## Slots

| Slot       | Description                                                                      |
| :--------- | :------------------------------------------------------------------------------- |
| `#cover`   | Full-bleed top cover area (pruned at build time via `$slots.cover` when omitted) |
| `#header`  | Custom card header content                                                       |
| `#extra`   | Top-right header action area                                                     |
| `#default` | Main card body content                                                           |
| `#footer`  | Footer action or metadata area                                                   |

## CSS Tokens

| Token               | Default                             | Description                                         |
| :------------------ | :---------------------------------- | :-------------------------------------------------- |
| `--lu-card-radius`  | `calc(var(--ui-radius, 6px) + 2px)` | Outer card border radius                            |
| `--lu-card-padding` | `20px`                              | Body padding (`sm`: `14px 16px`, `lg`: `26px 28px`) |
