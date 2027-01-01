---
title: Marquee
tier: 0 B JS
summary: 'Zero-JS CSS @keyframes seamless scroller with hover pause, edge fades, duplicate-track a11y, and reduced-motion support.'
---

Ideal for partner logo walls, capability badge strips, and horizontal testimonial ribbons. Built with duplicated tracks and pure CSS `@keyframes` for seamless looping (the second track is automatically marked `aria-hidden="true"`), keeping strictly **0 B JS**.

## Code Demos

:::demo marquee-basic
title: Capability Badges and Reverse-Direction Strip
description: Supports left/right direction, custom cycle duration in seconds, edge fade masks, and automatic pause on hover.
:::

:::demo marquee-custom
title: Custom Slot Content
description: Omit items to place any custom cards or testimonials inside the default slot.
:::

## Props

| Name           | Type                       | Default              | Description                                                   |
| :------------- | :------------------------- | :------------------- | :------------------------------------------------------------ |
| `items`        | `readonly LuMarqueeItem[]` | `[]`                 | Array of items (`label`, `subtitle`, `badge`, `icon`, `href`) |
| `speed`        | `number`                   | `28`                 | Duration of a single scroll cycle (seconds)                   |
| `direction`    | `'left' \| 'right'`        | `'left'`             | Scroll direction                                              |
| `pauseOnHover` | `boolean`                  | `true`               | Pause scrolling when hovered or focused                       |
| `fadeEdges`    | `boolean`                  | `true`               | Enable gradient fade masks on left and right edges            |
| `gap`          | `number`                   | `16`                 | Spacing between adjacent cards (px)                           |
| `ariaLabel`    | `string`                   | `'Marquee showcase'` | Accessible label on the outer region                          |

## Slots

| Slot      | Description                                                           |
| :-------- | :-------------------------------------------------------------------- |
| `default` | Custom scrolling content (automatically duplicated for seamless loop) |

## CSS Tokens

| Token                 | Default                             | Description                     |
| :-------------------- | :---------------------------------- | :------------------------------ |
| `--lu-marquee-radius` | `calc(var(--ui-radius, 6px) + 6px)` | Border radius of built-in cards |
