---
title: Compare Card
tier: 0 B JS
summary: Zero-JS two-column comparison card with WCAG AA positive/negative themes and customizable #left and #right slots.
---

Ideal for documentation, guides, and product comparisons showing recommended vs. avoided patterns side by side in pure CSS (**0 B JS**).

## Examples

:::demo compare-basic
title: Semantic Positive vs. Negative List
description: Switch between positive, negative, and neutral column tones via the left and right config objects.
:::

:::demo compare-slots
title: Custom Column Slots
description: Use #left and #right slots to place code snippets, badges, or rich prose inside either column.
:::

## Props

| Name    | Type              | Default | Description                                                                             |
| :------ | :---------------- | :------ | :-------------------------------------------------------------------------------------- |
| `left`  | `LuCompareColumn` | —       | Left column config (`title`, `badge`, `tone`, `items`), defaults to `tone: 'positive'`  |
| `right` | `LuCompareColumn` | —       | Right column config (`title`, `badge`, `tone`, `items`), defaults to `tone: 'negative'` |

## Slots

| Slot    | Description                                        |
| :------ | :------------------------------------------------- |
| `left`  | Custom left column body (overrides `left.items`)   |
| `right` | Custom right column body (overrides `right.items`) |

## CSS Tokens

| Token                 | Default                             | Description                   |
| :-------------------- | :---------------------------------- | :---------------------------- |
| `--lu-compare-gap`    | `16px`                              | Gap between the two columns   |
| `--lu-compare-radius` | `calc(var(--ui-radius, 6px) + 6px)` | Comparison card border radius |
