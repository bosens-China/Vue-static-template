---
title: Collapse
tier: 0 B JS
summary: Zero-JS accordion built on native <details>/<summary> with details[name] exclusivity and keyboard accessibility.
---

Collapsible content sections built on native `<details>` and `<summary>`, ideal for FAQs, config details, and long notes. Sharing the same `accordionGroup` automatically enables native accordion exclusivity (0 B JS).

## Examples

:::demo collapse-variants
title: Default, Card & Ghost Variants (Native Accordion Exclusivity)
description: Click headers to toggle panels; panels sharing accordion-group close siblings automatically with zero bytes of JavaScript.
:::

## Props

| Name             | Type                             | Default            | Description                                                    |
| :--------------- | :------------------------------- | :----------------- | :------------------------------------------------------------- |
| `title`          | `string`                         | `'Expand details'` | Summary header title                                           |
| `subtitle`       | `string`                         | `''`               | Secondary summary text on the right                            |
| `open`           | `boolean`                        | `false`            | Whether the panel starts expanded                              |
| `variant`        | `'default' \| 'card' \| 'ghost'` | `'default'`        | Border and background container style                          |
| `accordionGroup` | `string`                         | `''`               | Native `<details name>` group for mutually exclusive expansion |

## Slots

| Slot       | Description                   |
| :--------- | :---------------------------- |
| `#header`  | Custom summary header content |
| `#extra`   | Trailing header content       |
| `#default` | Expanded panel body content   |

## CSS Tokens

| Token                  | Default                 | Description                                 |
| :--------------------- | :---------------------- | :------------------------------------------ |
| `--lu-collapse-radius` | `var(--ui-radius, 6px)` | Outer panel border radius (`0` for `ghost`) |
