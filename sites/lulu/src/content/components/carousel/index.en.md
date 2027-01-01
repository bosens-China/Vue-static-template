---
title: Carousel
tier: Interactive · Native Scroll Snap
summary: Native CSS scroll-snap carousel with arrows, dot sync, keyboard navigation, multi-column view, and hover-paused autoplay.
---

Built directly on native CSS Scroll Snap and touch inertia, paired with minimal JS to keep dot indicators, arrow buttons, and keyboard navigation in sync while respecting `prefers-reduced-motion`.

## Examples

:::demo carousel-basic
title: Single-Column Carousel & Looping
description: Supports touch/wheel horizontal snap, prev/next arrows, dot indicators, and keyboard arrows (← / → / Home / End).
:::

:::demo carousel-multi
title: Multi-Column Slider & Custom Slot
description: Use items-per-view="2" (collapsing to 1 column on mobile) with the default slot for showcase strips.
:::

## Props

| Name           | Type                         | Default      | Description                                                                           |
| :------------- | :--------------------------- | :----------- | :------------------------------------------------------------------------------------ |
| `slides`       | `readonly LuCarouselSlide[]` | `[]`         | Built-in slide data (`title`, `description`, `badge`, `image`, `alt`, `href`, `meta`) |
| `itemsPerView` | `1 \| 2 \| 3`                | `1`          | Visible columns on desktop (automatically falls back to `1` at `<= 720px`)            |
| `arrows`       | `boolean`                    | `true`       | Whether to display previous/next arrow buttons                                        |
| `dots`         | `boolean`                    | `true`       | Whether to display bottom indicator dots                                              |
| `gap`          | `number`                     | `16`         | Gap between adjacent slides (px)                                                      |
| `loop`         | `boolean`                    | `false`      | Whether navigation wraps around at the ends                                           |
| `autoplay`     | `number`                     | `0`          | Auto-advance interval in ms (`0` disables; pauses on hover/focus)                     |
| `ariaLabel`    | `string`                     | `'Carousel'` | Accessible label on the outer region                                                  |

## Slots

| Slot      | Description                                                |
| :-------- | :--------------------------------------------------------- |
| `default` | Custom slide items (each direct child snaps automatically) |

## CSS Tokens

| Token                  | Default                             | Description                       |
| :--------------------- | :---------------------------------- | :-------------------------------- |
| `--lu-carousel-radius` | `calc(var(--ui-radius, 6px) + 6px)` | Built-in slide card border radius |
