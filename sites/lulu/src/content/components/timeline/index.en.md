---
title: Timeline
tier: 0 B JS
usageCode: '<LuTimeline :items="[{ time: ''2026-12'', title: ''Release v1.0'', variant: ''primary'' }]" />'
summary: 'Zero-JS semantic <ol> timeline for changelogs, archives, and roadmaps with colored dots and compact mode.'
---

Built with semantic `<ol>` and `<time>` elements plus pure CSS guide rails at strictly **0 B JS**, supporting clickable item links, status badges, and a `compact` layout for dense archives.

## Code Demos

:::demo timeline-basic
title: Release Changelog and Semantic Nodes
description: Differentiate major milestones, features, notices, and breaking changes via variant, with optional clickable title links.
:::

:::demo timeline-compact
title: Compact Archive Mode
description: Enable compact for blog yearly archives and condensed event streams.
:::

:::demo timeline-plain
title: Editorial Plain Appearance
description: Set appearance="plain" to strip dot halos and badge pills for publications or changelogs, or badge-appearance="plain" to simplify badges only.
:::

## Props

| Name              | Type                        | Default      | Description                                                                         |
| :---------------- | :-------------------------- | :----------- | :---------------------------------------------------------------------------------- |
| `items`           | `readonly LuTimelineItem[]` | `[]`         | Timeline nodes (`time`, `title`, `description`, `badge`, `variant`, `href`)         |
| `compact`         | `boolean`                   | `false`      | Compact spacing and smaller node dots                                               |
| `appearance`      | `'default' \| 'plain'`      | `'default'`  | Overall visual style; `plain` removes dot halos and defaults to text-only badges    |
| `badgeAppearance` | `'subtle' \| 'plain'`       | `undefined`  | Badge style; follows `appearance` (`plain` defaults to text-only) unless overridden |
| `ariaLabel`       | `string`                    | `'Timeline'` | Accessible label on the `<ol>` element                                              |

## CSS Tokens

| Token               | Default | Description                                    |
| :------------------ | :------ | :--------------------------------------------- |
| `--lu-timeline-gap` | `22px`  | Vertical spacing between nodes in default mode |
