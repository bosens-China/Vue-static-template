---
title: Dialog
tier: Interactive
summary: Accessible modal built on native <dialog> with three sizes, danger confirm variant, custom trigger, and backdrop dismissal.
---

Accessible modal dialog built on native `<dialog>` Top Layer for confirmations, destructive action guards, and short forms. Use `LuDrawer` for complex multi-field settings or long content.

## Examples

:::demo confirm-danger
title: Standard Confirm, Danger Action & Controlled v-model:open
description: Highlight irreversible actions with confirm-variant="danger", or drive visibility externally with v-model:open and :show-trigger="false".
:::

## Props

| Name              | Type                                            | Default         | Description                                                       |
| :---------------- | :---------------------------------------------- | :-------------- | :---------------------------------------------------------------- |
| `open`            | `boolean`                                       | `undefined`     | Controlled open state (`v-model:open`; uncontrolled when omitted) |
| `showTrigger`     | `boolean`                                       | `true`          | Whether to render the built-in trigger button                     |
| `title`           | `string`                                        | `'Notice'`      | Dialog heading                                                    |
| `description`     | `string`                                        | `''`            | Subtitle below the heading                                        |
| `size`            | `'sm' \| 'md' \| 'lg'`                          | `'md'`          | Width preset                                                      |
| `width`           | `string`                                        | `''`            | Custom width (overrides `size`)                                   |
| `triggerLabel`    | `string`                                        | `'Open dialog'` | Default trigger button text                                       |
| `triggerVariant`  | `'default' \| 'primary' \| 'danger' \| 'ghost'` | `'primary'`     | Default trigger button variant                                    |
| `confirmText`     | `string`                                        | `'Confirm'`     | Confirm button text                                               |
| `cancelText`      | `string`                                        | `'Cancel'`      | Cancel button text                                                |
| `confirmVariant`  | `'primary' \| 'danger'`                         | `'primary'`     | Confirm button semantic variant                                   |
| `showFooter`      | `boolean`                                       | `true`          | Whether to render the default footer actions                      |
| `closeOnBackdrop` | `boolean`                                       | `true`          | Whether clicking the backdrop closes the dialog                   |

## Events

| Event          | Payload                   | Description                                       |
| :------------- | :------------------------ | :------------------------------------------------ |
| `@update:open` | `(open: boolean) => void` | Emitted when open state changes (`v-model:open`)  |
| `@open`        | `() => void`              | Emitted when the dialog opens                     |
| `@close`       | `() => void`              | Emitted when the dialog closes                    |
| `@confirm`     | `() => void`              | Emitted when the confirm button is clicked        |
| `@cancel`      | `() => void`              | Emitted on cancel click, backdrop click, or `Esc` |

## Slots

| Slot       | Description                  |
| :--------- | :--------------------------- |
| `#trigger` | Custom trigger element       |
| `#header`  | Custom dialog header         |
| `#default` | Main dialog body content     |
| `#footer`  | Custom dialog footer actions |

## CSS Tokens

| Token                 | Default                             | Description                               |
| :-------------------- | :---------------------------------- | :---------------------------------------- |
| `--lu-dialog-radius`  | `calc(var(--ui-radius, 6px) + 4px)` | Outer dialog border radius                |
| `--lu-dialog-padding` | `20px`                              | Body and header/footer horizontal padding |
