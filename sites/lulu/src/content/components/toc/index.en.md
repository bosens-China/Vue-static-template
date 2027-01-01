---
title: Table of Contents
tier: Interactive
usageCode: '<LuToc :items="[{ id: ''intro'', title: ''Introduction'' }, { id: ''usage'', title: ''Usage'', level: 3 }]" />'
summary: 'Scroll-spy table of contents with hash sync on desktop that collapses into native <details> on narrow screens.'
---

Designed for documentation, blog posts, and long-form articles. Tracks scroll position on desktop to highlight the active heading, sync the URL hash, and scroll the panel into view; on narrow viewports (`<= 1024px`), collapses into a native `<details>` drawer that closes automatically when an item is selected.

## Code Demos

:::demo toc-basic
title: Hierarchical Outline and Scroll Spy Highlighting
description: Supports h2/h3 indentation, sticky positioning on desktop, and automatic native details collapse on mobile viewports.
:::

## Props

| Name                  | Type                        | Default          | Description                                                                                            |
| :-------------------- | :-------------------------- | :--------------- | :----------------------------------------------------------------------------------------------------- |
| `items`               | `readonly LuTocInputItem[]` | `[]`             | Heading items; accepts `{ id, title, level?: 2 \| 3 }` or `usePage().headings` (`{ id, text, depth }`) |
| `title`               | `string`                    | `'On this page'` | Heading label and accessible `aria-label`                                                              |
| `minDepth`            | `number`                    | `2`              | Minimum heading depth included (skips `h1` by default)                                                 |
| `maxDepth`            | `number`                    | `3`              | Maximum heading depth included                                                                         |
| `activeOffset`        | `number`                    | `100`            | Viewport top offset threshold for activating a section (px)                                            |
| `sticky`              | `boolean`                   | `true`           | Enable `position: sticky` on desktop                                                                   |
| `collapsibleOnMobile` | `boolean`                   | `true`           | Collapse into native `<details>` at `<= 1024px`                                                        |
| `syncHash`            | `boolean`                   | `true`           | Sync the URL hash via `replaceState` while scrolling                                                   |

## CSS Tokens

| Token                 | Default                                                | Description                                  |
| :-------------------- | :----------------------------------------------------- | :------------------------------------------- |
| `--lu-toc-width`      | `200px`                                                | Desktop outline width                        |
| `--lu-toc-top`        | `calc(var(--site-header-height, 60px) + 28px)`         | Sticky top offset                            |
| `--lu-toc-max-height` | `calc(100vh - var(--site-header-height, 60px) - 56px)` | Maximum internal scroll height               |
| `--lu-toc-radius`     | `calc(var(--ui-radius, 6px) + 2px)`                    | Border radius of the mobile collapsible card |
