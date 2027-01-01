---
title: Kbd
tier: 0 B JS
summary: Semantic native <kbd> shortcut badge with subtle keycap depth in sm and md sizes for command palettes and hints.
---

Keyboard shortcut badge built on native `<kbd>`, suited for command palette triggers, toolbar hints, and documentation keystroke callouts (0 B JS).

## Examples

:::demo shortcuts
title: Common Key Combinations & Two Sizes
description: Supports sm (for toolbars and search inputs) and md (for inline documentation prose).
:::

## Props

| Name   | Type           | Default | Description             |
| :----- | :------------- | :------ | :---------------------- |
| `size` | `'sm' \| 'md'` | `'md'`  | Keycap size and padding |

## Slots

| Slot       | Description    |
| :--------- | :------------- |
| `#default` | Key label text |
