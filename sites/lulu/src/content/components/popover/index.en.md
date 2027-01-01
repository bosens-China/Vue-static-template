---
title: Popover
tier: Interactive
summary: 'Lightweight popover on native HTML popover="auto" with Top Layer rendering, light dismiss, and popconfirm mode.'
---

Built on native HTML `popover="auto"` and the browser Top Layer so panels are never clipped by `overflow: hidden` ancestors. Supports outside-click and `Esc` light dismissal, plus a built-in Popconfirm confirmation footer.

## Code Demos

:::demo popover-basic
title: Rich Content Popover and Popconfirm Mode
description: Clicking outside or pressing Esc dismisses natively; enable confirm for a lightweight confirmation popover.
:::

## Props

| Name             | Type                                     | Default          | Description                                                                 |
| :--------------- | :--------------------------------------- | :--------------- | :-------------------------------------------------------------------------- |
| `open`           | `boolean`                                | `undefined`      | Controlled open state (`v-model:open`; uncontrolled when omitted)           |
| `showTrigger`    | `boolean`                                | `true`           | Render built-in trigger button (set `false` when driven externally)         |
| `title`          | `string`                                 | `''`             | Popover heading                                                             |
| `description`    | `string`                                 | `''`             | Popover body text                                                           |
| `triggerLabel`   | `string`                                 | `'Open popover'` | Default trigger button label (used when `#trigger` slot is omitted)         |
| `placement`      | `'top' \| 'bottom' \| 'left' \| 'right'` | `'bottom'`       | Preferred placement relative to trigger (flips/clamps on viewport overflow) |
| `width`          | `string`                                 | `'280px'`        | Popover panel width                                                         |
| `confirm`        | `boolean`                                | `false`          | Enable Popconfirm action footer                                             |
| `confirmText`    | `string`                                 | `'Confirm'`      | Confirm button label                                                        |
| `cancelText`     | `string`                                 | `'Cancel'`       | Cancel button label                                                         |
| `confirmVariant` | `'primary' \| 'danger' \| 'success'`     | `'primary'`      | Semantic variant for the confirm button                                     |

## Events

| Event          | Payload                   | Description                                          |
| :------------- | :------------------------ | :--------------------------------------------------- |
| `@update:open` | `(open: boolean) => void` | Emitted when open state changes (for `v-model:open`) |
| `@open`        | `() => void`              | Emitted when the popover opens                       |
| `@close`       | `() => void`              | Emitted when the popover closes                      |
| `@confirm`     | `() => void`              | Emitted when confirm is clicked in confirm mode      |
| `@cancel`      | `() => void`              | Emitted when cancel is clicked in confirm mode       |

## Slots

| Slot       | Description                                               |
| :--------- | :-------------------------------------------------------- |
| `#trigger` | Custom trigger element (such as `LuButton` or `LuAvatar`) |
| `#default` | Rich body content inside the popover                      |
| `#footer`  | Custom action footer in confirm mode                      |

## CSS Tokens

| Token                  | Default                             | Description                |
| :--------------------- | :---------------------------------- | :------------------------- |
| `--lu-popover-padding` | `14px 16px`                         | Inner padding of the panel |
| `--lu-popover-radius`  | `calc(var(--ui-radius, 6px) + 2px)` | Border radius of the panel |
