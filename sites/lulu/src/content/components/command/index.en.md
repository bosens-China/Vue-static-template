---
title: Command Palette
tier: Interactive
summary: Global ⌘K search modal on native <dialog> Top Layer with combobox semantics and multi-instance shortcut safety.
---

A `⌘K` / `Ctrl+K` command search modal built on native `<dialog>` Top Layer. Supports static `items` or lazy `indexUrl` JSON loading on first open, grouped filtering, arrow-key navigation, reliable `Escape` closing, `combobox` ARIA semantics, and compact icon-only trigger mode below `640px`.

## Examples

:::demo palette
title: Command Palette Interaction Demo
description: Click the trigger button below (or press Ctrl+K / ⌘K) to search items with keyboard navigation.
:::

## Props

| Name                   | Type                       | Default                            | Description                                                                                         |
| :--------------------- | :------------------------- | :--------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `open`                 | `boolean`                  | `undefined`                        | Controlled open state (`v-model:open`; uncontrolled when omitted)                                   |
| `showTrigger`          | `boolean`                  | `true`                             | Whether to render the built-in trigger button                                                       |
| `triggerVariant`       | `'default' \| 'ghost'`     | `'default'`                        | Trigger visual style (`'ghost'` renders a borderless transparent button)                            |
| `items`                | `readonly LuCommandItem[]` | `[]`                               | Static search entries (`id`, `title`, `subtitle?`, `group`, `href?`, `keywords?`)                   |
| `indexUrl`             | `string`                   | `''`                               | Async JSON index URL fetched once on first open (`LuCommandItem[]` or `{ items: LuCommandItem[] }`) |
| `hrefPrefix`           | `string`                   | `''`                               | Base prefix for resolving relative item links across nested routes (such as `rootPrefix`)           |
| `triggerLabel`         | `string`                   | `'Search...'`                      | Trigger button label (hidden with shortcut badge at `<= 640px`)                                     |
| `triggerAriaLabel`     | `string`                   | `'Open global search'`             | Accessible `aria-label` for the trigger button                                                      |
| `dialogLabel`          | `string`                   | `'Site search'`                    | Accessible `aria-label` for the `<dialog>`                                                          |
| `inputAriaLabel`       | `string`                   | `'Search query'`                   | Accessible `aria-label` for the search input                                                        |
| `placeholder`          | `string`                   | `'Search components, keywords...'` | Input placeholder text                                                                              |
| `shortcut`             | `string`                   | `undefined`                        | Custom shortcut badge text (overrides auto-derived `⌘<KEY>`)                                        |
| `shortcutKey`          | `string`                   | `undefined`                        | Global `⌘` / `Ctrl` shortcut key (defaults to `'k'`; pass `''` to disable)                          |
| `emptyText`            | `string`                   | `'No matching items found'`        | Empty state message when no entries match                                                           |
| `loadingText`          | `string`                   | `'Loading search index...'`        | Loading message while fetching `indexUrl`                                                           |
| `enableGlobalShortcut` | `boolean`                  | `true`                             | Registers global shortcut listener (yields automatically when another `<dialog>` is open)           |

## Events

| Event          | Payload                         | Description                                                                |
| :------------- | :------------------------------ | :------------------------------------------------------------------------- |
| `@update:open` | `(open: boolean) => void`       | Emitted when open state changes (`v-model:open`)                           |
| `@select`      | `(item: LuCommandItem) => void` | Emitted when an item is selected (dispatched directly if `href` is absent) |

## CSS Tokens

| Token                           | Default                      | Description                         |
| :------------------------------ | :--------------------------- | :---------------------------------- |
| `--lu-cmd-trigger-bg`           | `var(--ui-light, #f7f9fa)`   | Default trigger background          |
| `--lu-cmd-trigger-border`       | `var(--ui-border, #dcdfe6)`  | Default trigger border color        |
| `--lu-cmd-trigger-color`        | `var(--ui-gray, #767f90)`    | Default trigger text and icon color |
| `--lu-cmd-trigger-hover-bg`     | `var(--lu-cmd-trigger-bg)`   | Hover trigger background            |
| `--lu-cmd-trigger-hover-border` | `var(--ui-blue, #2a80eb)`    | Hover trigger border color          |
| `--lu-cmd-trigger-hover-color`  | `var(--ui-heading, #1e2433)` | Hover trigger text and icon color   |
