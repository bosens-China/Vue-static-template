---
title: Image & Lightbox
tier: 0 B JS (default)
summary: Responsive image and caption wrapper with aspect ratio cropping, radius, and opt-in native dialog lightbox preview.
---

Displays article illustrations, cover images, and screenshots. When `preview=false` (default), it compiles to a pure static `<figure>` with **0 B JS**. Enabling `preview` opens a native `<dialog>` lightbox on click with `Esc` / backdrop close and **scroll-wheel zoom** (`50%`–`400%`).

## Examples

:::demo basic
title: Aspect Ratios, Object Fit & Captions
description: Supports 16/9, 4/3, 1/1, auto, or custom CSS aspect-ratio values with cover / contain fitting.
:::

:::demo preview
title: Native Dialog Lightbox Preview
description: Click or press Enter when preview is enabled; scroll wheel zooms (50%–400%), double-click toggles 200% / 100%, and zoomed images support drag panning.
:::

## Lightbox Zoom Controls

- **Wheel zoom**: Scroll up to zoom in and down to zoom out smoothly between `50%` and `400%` while blocking background page scroll.
- **Bottom toolbar**: Zoom out, current percentage readout, zoom in, and `1:1` reset controls; keyboard `+` / `-` / `0` shortcuts are also supported.
- **Double-click toggle**: Switches between `200%` and `100%`; drag to pan when zoomed in.
- Every open/close resets zoom back to `100%`. Zoom logic loads only when `preview` is enabled, keeping `preview=false` at **0 B JS**.

## Props

| Name          | Type                                                  | Default   | Description                                                    |
| :------------ | :---------------------------------------------------- | :-------- | :------------------------------------------------------------- |
| `src`         | `string`                                              | —         | Image URL (required)                                           |
| `alt`         | `string`                                              | `''`      | Alternative text (accessibility and lightbox caption fallback) |
| `caption`     | `string`                                              | `''`      | Caption text below the image                                   |
| `aspectRatio` | `'16/9' \| '4/3' \| '1/1' \| 'auto' \| (string & {})` | `'auto'`  | Container aspect ratio                                         |
| `fit`         | `'cover' \| 'contain'`                                | `'cover'` | Image `object-fit` strategy                                    |
| `radius`      | `string`                                              | `''`      | Custom border radius (overrides `--lu-image-radius`)           |
| `width`       | `string`                                              | `''`      | Container width (such as `'420px'`)                            |
| `height`      | `string`                                              | `''`      | Image frame height                                             |
| `loading`     | `'lazy' \| 'eager'`                                   | `'lazy'`  | Native loading attribute                                       |
| `preview`     | `boolean`                                             | `false`   | Enables click-to-zoom native dialog lightbox                   |

## CSS Tokens

| Token               | Default                             | Description                            |
| :------------------ | :---------------------------------- | :------------------------------------- |
| `--lu-image-radius` | `calc(var(--ui-radius, 6px) + 2px)` | Image frame and lightbox border radius |
| `--lu-image-border` | `var(--ui-light-border, #ebeef2)`   | Image frame border color               |
