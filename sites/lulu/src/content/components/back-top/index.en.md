---
title: Back Top
tier: Interactive
summary: Lightweight floating back-to-top button that reveals after scrolling and respects prefers-reduced-motion.
---

Ideal for long-form documentation, blog posts, and landing pages. Fades in once the scroll threshold is exceeded and removes itself from the keyboard focus order when hidden (`tabindex="-1"` / `aria-hidden="true"`).

## Examples

:::demo back-top-basic
title: Floating Back-to-Top Button & Text Label
description: Appears at the bottom-right corner after scrolling past 240px; set show-text to display a visible text label alongside the icon.
:::

## Props

| Name               | Type               | Default         | Description                                           |
| :----------------- | :----------------- | :-------------- | :---------------------------------------------------- |
| `visibilityHeight` | `number`           | `320`           | Scroll offset (px) required before showing the button |
| `right`            | `number \| string` | `24`            | Distance from the right edge of the viewport          |
| `bottom`           | `number \| string` | `24`            | Distance from the bottom edge of the viewport         |
| `label`            | `string`           | `'Back to top'` | Accessible `aria-label` and optional visible text     |
| `showText`         | `boolean`          | `false`         | Whether to display the text label alongside the icon  |

## CSS Tokens

| Token                   | Default                             | Description             |
| :---------------------- | :---------------------------------- | :---------------------- |
| `--lu-back-top-size`    | `40px`                              | Button width and height |
| `--lu-back-top-radius`  | `999px`                             | Button border radius    |
| `--lu-back-top-z-index` | `calc(var(--ui-z-index, 100) + 10)` | Floating stacking level |
