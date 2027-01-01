---
title: Prose
tier: 0 B JS
summary: 'Zero-dependency Markdown typography wrapper scoping .lu-prose / .md-prose with opt-in copy buttons and image lightbox.'
---

Typography container for rendered Markdown HTML or authored documentation content, covering heading anchors, lists, task lists, GFM callouts, code blocks, responsive tables, footnotes, and collapsible details. Ships **0 B JS** by default, injecting a lightweight event-delegated script only when `copyable` or `zoomable` is enabled.

## Code Demos

:::demo basic
title: Base Typography and GFM Elements
description: Showcases headings, blockquotes, callouts, task lists, tables, and native details collapsibles.
:::

:::demo interactive
title: Code Copy Buttons and Image Lightbox
description: Enabling copyable and zoomable automatically attaches copy buttons to plain pre blocks and binds a native dialog lightbox to images.
:::

## Props

| Name       | Type                   | Default | Description                                           |
| :--------- | :--------------------- | :------ | :---------------------------------------------------- |
| `size`     | `'sm' \| 'md' \| 'lg'` | `'md'`  | Base font size and line-height preset                 |
| `maxWidth` | `string`               | `''`    | Maximum prose width (e.g. `'720px'`)                  |
| `html`     | `string`               | `''`    | Optional pre-rendered HTML string; falls back to slot |
| `copyable` | `boolean`              | `false` | Enable delegated copy buttons on code blocks          |
| `zoomable` | `boolean`              | `false` | Enable native `<dialog>` lightbox preview for images  |

## Slots

| Slot      | Description                                          |
| :-------- | :--------------------------------------------------- |
| `default` | Custom prose content (rendered when `html` is empty) |

## CSS Tokens

| Token                    | Default                      | Description          |
| :----------------------- | :--------------------------- | :------------------- |
| `--lu-prose-font-size`   | `14.5px`                     | Base prose font size |
| `--lu-prose-line-height` | `1.72`                       | Prose line height    |
| `--lu-prose-text`        | `var(--ui-dark, #4c5161)`    | Body text color      |
| `--lu-prose-heading`     | `var(--ui-heading, #1e2433)` | Heading text color   |
