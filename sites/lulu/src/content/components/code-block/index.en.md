---
title: Code Block
tier: Interactive
summary: Dual-theme Shiki syntax block container with one-click copy, prefix label, CSS line numbers, and max-height scrolling.
---

Renders pre-highlighted syntax blocks with one-click clipboard copy. Shiki dual-theme HTML (`github-light` / `github-dark`) is generated at build time with zero highlighter shipped to the client. The `32px` ghost copy button stays lightweight, and duplicate language badges are automatically hidden when `title` is empty or matches `lang` case-insensitively.

## Examples

:::demo highlight
title: Dual-Theme Shiki Highlighting & One-Click Copy
description: Toggling light/dark mode updates the code block background and every syntax token color immediately.
:::

:::demo options
title: Prefix Label, Pure CSS Line Numbers & Max-Height Scroll
description: Add a category tag via label, enable pure CSS line counters (0 B JS) with lineNumbers, and constrain viewport height via maxHeight.
:::

## Props

| Name              | Type      | Default | Description                                                                                                                   |
| :---------------- | :-------- | :------ | :---------------------------------------------------------------------------------------------------------------------------- |
| `title`           | `string`  | `''`    | Header filename or snippet title                                                                                              |
| `label`           | `string`  | `''`    | Functional prefix badge before the title (such as `'Type'`)                                                                   |
| `lang`            | `string`  | `'vue'` | Language identifier shown as a secondary suffix when distinct from `title`                                                    |
| `code`            | `string`  | `''`    | Raw source fallback when `highlightedHtml` is absent (copy reads rendered `<code>` DOM text to avoid duplicate serialization) |
| `highlightedHtml` | `string`  | `''`    | Pre-rendered Shiki dual-theme HTML string                                                                                     |
| `showHeader`      | `boolean` | `true`  | Whether to display the header bar and copy button                                                                             |
| `lineNumbers`     | `boolean` | `false` | Enables pure CSS line counters on Shiki `.line` elements                                                                      |
| `maxHeight`       | `string`  | `''`    | Maximum code body height (such as `'360px'`) before scrolling                                                                 |
| `copyable`        | `boolean` | `true`  | Whether to show the copy button (client JS is pruned when `false`)                                                            |
