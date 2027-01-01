---
title: Demo Block
tier: Interactive
summary: Documentation showcase wrapper with collapsible source drawer, one-click copy, badges, and #actions / #code slots.
---

Packages an interactive preview stage with a collapsible source-code drawer, built for documentation sites, design system galleries, and preview-plus-code workflows.

## Examples

:::demo basic
title: Basic Showcase Container
description: Built-in title, description, badge, language label, one-click copy, and source toggle.
:::

:::demo custom-code
title: Custom Toolbar & Code Slots
description: Use #actions and #code slots to customize toolbar buttons or mount a multi-tab code viewer.
:::

## Props

| Name              | Type      | Default  | Description                                           |
| :---------------- | :-------- | :------- | :---------------------------------------------------- |
| `title`           | `string`  | `'Demo'` | Demo block heading                                    |
| `description`     | `string`  | `''`     | Description shown below the heading                   |
| `anchorId`        | `string`  | `''`     | Heading anchor `id` for table-of-contents links       |
| `badge`           | `string`  | `''`     | Status badge displayed beside the title               |
| `code`            | `string`  | `''`     | Raw source code (used for copying and plain fallback) |
| `highlightedHtml` | `string`  | `''`     | Pre-rendered Shiki syntax-highlighted HTML            |
| `lang`            | `string`  | `''`     | Language label shown on the left of the toolbar       |
| `defaultExpanded` | `boolean` | `false`  | Whether the source drawer starts expanded             |
| `copyable`        | `boolean` | `true`   | Whether to display the copy button                    |

## Slots

| Slot      | Description                                               |
| :-------- | :-------------------------------------------------------- |
| `default` | Interactive preview stage content                         |
| `actions` | Custom actions on the left side of the toolbar            |
| `code`    | Custom source view (overrides `highlightedHtml` / `code`) |

## CSS Tokens

| Token               | Default                             | Description                    |
| :------------------ | :---------------------------------- | :----------------------------- |
| `--lu-demo-border`  | `var(--ui-border, #dcdfe6)`         | Container border color         |
| `--lu-demo-radius`  | `calc(var(--ui-radius, 6px) + 2px)` | Container border radius        |
| `--lu-demo-bg`      | `var(--ui-page-bg, #ffffff)`        | Preview stage background color |
| `--lu-demo-padding` | `24px 20px`                         | Preview stage padding          |
