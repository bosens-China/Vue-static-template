---
title: Drawer
tier: Interactive
summary: Side sheet built on native <dialog> Top Layer with left/right placement, three widths, Esc close, and backdrop dismiss.
---

Slide-over panel built on native `<dialog>` Top Layer to avoid `z-index` conflicts. Its body uses lightweight native scrolling (`overflow-y: auto` + `overscroll-behavior: contain` without pulling in `LuScrollbar`), ideal for navigation menus, detail views, and settings forms.

## Examples

:::demo drawer-placements
title: Right Slide-Over, Left Navigation & Controlled Drawer
description: Supports placement="right" / "left", sm / md / lg presets, icon triggers, and controlled state via v-model:open with :show-trigger="false".
:::

## Props

| Name               | Type                                          | Default         | Description                                                       |
| :----------------- | :-------------------------------------------- | :-------------- | :---------------------------------------------------------------- |
| `open`             | `boolean`                                     | `undefined`     | Controlled open state (`v-model:open`; uncontrolled when omitted) |
| `showTrigger`      | `boolean`                                     | `true`          | Whether to render the built-in trigger button                     |
| `title`            | `string`                                      | `'Drawer'`      | Drawer heading                                                    |
| `description`      | `string`                                      | `''`            | Subtitle below the heading                                        |
| `placement`        | `'right' \| 'left'`                           | `'right'`       | Edge from which the drawer slides in                              |
| `size`             | `'sm' \| 'md' \| 'lg'`                        | `'md'`          | Width preset                                                      |
| `width`            | `string`                                      | `''`            | Custom drawer width (overrides `size` and `--lu-drawer-width`)    |
| `showFooter`       | `boolean`                                     | `false`         | Whether to render the default footer actions                      |
| `confirmText`      | `string`                                      | `'Confirm'`     | Confirm button text                                               |
| `cancelText`       | `string`                                      | `'Cancel'`      | Cancel button text                                                |
| `confirmVariant`   | `'primary' \| 'danger'`                       | `'primary'`     | Confirm button semantic variant                                   |
| `closeOnBackdrop`  | `boolean`                                     | `true`          | Whether clicking the backdrop closes the drawer                   |
| `triggerLabel`     | `string`                                      | `'Open drawer'` | Default trigger button text                                       |
| `triggerVariant`   | `'default' \| 'primary' \| 'ghost' \| 'text'` | `'default'`     | Default trigger button variant                                    |
| `triggerSize`      | `'sm' \| 'md' \| 'lg'`                        | `'md'`          | Default trigger button size                                       |
| `triggerIcon`      | `LuIconName`                                  | `undefined`     | Leading icon for the default trigger button                       |
| `triggerIconOnly`  | `boolean`                                     | `false`         | Renders the default trigger as an icon-only button                |
| `triggerAriaLabel` | `string`                                      | `''`            | Accessible `aria-label` for the trigger button                    |

## Events

| Event          | Payload                   | Description                                       |
| :------------- | :------------------------ | :------------------------------------------------ |
| `@update:open` | `(open: boolean) => void` | Emitted when open state changes (`v-model:open`)  |
| `@open`        | `() => void`              | Emitted when the drawer opens                     |
| `@close`       | `() => void`              | Emitted when the drawer closes                    |
| `@confirm`     | `() => void`              | Emitted when the footer confirm button is clicked |
| `@cancel`      | `() => void`              | Emitted on cancel click, backdrop click, or `Esc` |

## Slots

| Slot       | Description                  |
| :--------- | :--------------------------- |
| `#trigger` | Custom trigger element       |
| `#header`  | Custom drawer header         |
| `#default` | Main drawer body content     |
| `#footer`  | Custom drawer footer actions |

## CSS Tokens

| Token                 | Default                                | Description                      |
| :-------------------- | :------------------------------------- | :------------------------------- |
| `--lu-drawer-width`   | `420px` (`sm`: `340px`, `lg`: `560px`) | Drawer panel width               |
| `--lu-drawer-padding` | `20px`                                 | Header, body, and footer padding |
