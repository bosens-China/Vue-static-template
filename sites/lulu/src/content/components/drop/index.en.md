---
title: Dropdown
tier: Interactive
summary: Secondary action menu with three sizes, custom triggers, arrow/Home/End keyboard navigation, and outside-click close.
---

Organizes row-level secondary actions, export options, and tool menus with full keyboard navigation and outside-click dismissal. Use `LuSelect` for form value selection.

## Examples

:::demo drop-basic
title: Sizes, Alignment & Custom Triggers
description: Supports sm / md / lg sizes, #trigger customization, and full ↑/↓/Home/End/Esc keyboard navigation.
:::

## Props

| Name           | Type                    | Default          | Description                                                       |
| :------------- | :---------------------- | :--------------- | :---------------------------------------------------------------- |
| `open`         | `boolean`               | `undefined`      | Controlled open state (`v-model:open`; uncontrolled when omitted) |
| `showTrigger`  | `boolean`               | `true`           | Whether to render the built-in trigger button                     |
| `triggerLabel` | `string`                | `'More actions'` | Default trigger button label                                      |
| `items`        | `readonly LuDropItem[]` | `[]`             | Menu item array (`value`, `label`, `hint?`, `disabled?`)          |
| `align`        | `'left' \| 'right'`     | `'left'`         | Horizontal alignment of the dropdown panel                        |
| `size`         | `'sm' \| 'md' \| 'lg'`  | `'md'`           | Default trigger button size                                       |

## Events

| Event          | Payload                   | Description                                             |
| :------------- | :------------------------ | :------------------------------------------------------ |
| `@update:open` | `(open: boolean) => void` | Emitted when open state changes (`v-model:open`)        |
| `@select`      | `(value: string) => void` | Emitted when an item is clicked or activated with Enter |

## Slots

| Slot       | Description                                                     |
| :--------- | :-------------------------------------------------------------- |
| `#trigger` | Custom trigger element (such as `<LuButton>` or an icon button) |

## CSS Tokens

| Token                 | Default                 | Description                              |
| :-------------------- | :---------------------- | :--------------------------------------- |
| `--lu-drop-min-width` | `196px`                 | Minimum dropdown panel width             |
| `--lu-drop-radius`    | `var(--ui-radius, 6px)` | Trigger and dropdown panel border radius |
