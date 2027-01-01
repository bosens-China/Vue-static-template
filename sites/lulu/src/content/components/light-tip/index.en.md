---
title: Light Tip
tier: Interactive
usageCode: '<LuLightTip trigger-label="Show Saved Tip" message="Synced to local storage" variant="success" />'
summary: 'Top floating toast notification supporting both declarative triggers and the imperative useLightTip() composable.'
---

Lightweight top-centered floating toast feedback. Use `<LuLightTip>` directly for simple button triggers, or call the imperative `useLightTip()` composable across components and async callbacks.

## Code Demos

:::demo declarative
title: Declarative Light Tip and Semantic Tones
description: Click a button to display a top floating toast that auto-dismisses after 2.6 seconds, or click the toast itself to close early.
:::

:::demo composable
title: Imperative useLightTip() Calls
description: Invoke tip.success() or tip.error() from any script without coupling to a built-in trigger button.
:::

## Props

| Name           | Type                                              | Default            | Description                                                 |
| :------------- | :------------------------------------------------ | :----------------- | :---------------------------------------------------------- |
| `triggerLabel` | `string`                                          | `'Show Light Tip'` | Label for the default trigger button                        |
| `message`      | `string`                                          | `'Completed'`      | Notification message body                                   |
| `variant`      | `'default' \| 'success' \| 'danger' \| 'loading'` | `'success'`        | Semantic tone and icon                                      |
| `duration`     | `number`                                          | `2600`             | Auto-dismiss delay in milliseconds (`0` disables auto-hide) |

## Slots

| Slot       | Description            |
| :--------- | :--------------------- |
| `#trigger` | Custom trigger element |

## useLightTip() Imperative API

Import from `@vue-static-template/lulu/composables/useLightTip` to trigger global notifications from any script:

| Name      | Type                                                                        | Default | Description                                                       |
| :-------- | :-------------------------------------------------------------------------- | :------ | :---------------------------------------------------------------- |
| `show`    | `(message: string, variant?: LuLightTipVariant, duration?: number) => void` | `—`     | Display a light tip with the specified variant and duration       |
| `success` | `(message: string, duration?: number) => void`                              | `—`     | Show a success tip (default `2400ms`)                             |
| `danger`  | `(message: string, duration?: number) => void`                              | `—`     | Show a danger tip (default `3000ms`)                              |
| `error`   | `(message: string, duration?: number) => void`                              | `—`     | Alias of `danger()` (default `3000ms`)                            |
| `loading` | `(message: string, duration?: number) => void`                              | `—`     | Show a loading tip (persists by default until `hide()` is called) |
| `hide`    | `() => void`                                                                | `—`     | Immediately dismiss the active tip and clear its timer            |

## CSS Tokens

| Token                   | Default                 | Description                      |
| :---------------------- | :---------------------- | :------------------------------- |
| `--lu-light-tip-radius` | `var(--ui-radius, 6px)` | Border radius of the tip overlay |
