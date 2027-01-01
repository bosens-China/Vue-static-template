---
title: Empty State
tier: 0 B JS
summary: Placeholder for empty data or zero search results with icon container, title, description, and action slot.
---

Consistent placeholder feedback for empty search results, empty lists, and uninitialized modules, supporting compact spacing and a recovery action slot (0 B JS).

## Examples

:::demo empty-states
title: Basic Empty State & Guided Action Button
description: Supports compact padding (for drawers or sidebars) and an #action slot for recovery triggers.
:::

## Props

| Name          | Type         | Default     | Description                                              |
| :------------ | :----------- | :---------- | :------------------------------------------------------- |
| `title`       | `string`     | `'No data'` | Empty state heading                                      |
| `description` | `string`     | `''`        | Secondary guidance copy                                  |
| `icon`        | `LuIconName` | `'search'`  | `LuIcon` name rendered inside the centered icon frame    |
| `compact`     | `boolean`    | `false`     | Compact vertical padding for drawers or small containers |

## Slots

| Slot      | Description                                          |
| :-------- | :--------------------------------------------------- |
| `#action` | Recovery or call-to-action button area at the bottom |
