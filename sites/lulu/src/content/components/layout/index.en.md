---
title: Layout & Container
tier: 0 B JS
summary: Zero-JS page skeleton (LuLayout) and centered max-width wrapper (LuContainer) with five presets and auto-collapsing slots.
---

`LuLayout` renders a Header + Sider + Main + Footer page skeleton: optional slots are statically pruned via `$slots.*` at build time (omitting `#header`, `#sider`, or `#footer` emits no empty wrapper DOM), and the sidebar uses lightweight native scrolling (thin scrollbar appears on hover/focus without pulling in `LuScrollbar`). `LuContainer` (exported independently at `@vue-static-template/lulu/LuContainer.vue`) centers prose and landing sections with responsive safe horizontal padding (**0 B JS** by default).

## Examples

:::demo layout-shell
title: Header + Sider + Main + Footer Page Shell (LuLayout)
description: Features lightweight native sidebar scrolling, left/right sider placement, responsive breakpoints, and hairline dividers.
:::

:::demo container-sizes
title: Five Max-Width Presets (LuContainer)
description: Provides sm (680px), md (960px), lg (1200px), xl (1440px), and full (100%) presets for reading and wide layouts.
:::

:::demo container-padding
title: Padding Presets & Semantic Elements (LuContainer)
description: Control horizontal spacing via padding and choose div, section, main, or article via as.
:::

## LuLayout Props

| Name                   | Type                   | Default                | Description                                                                                                                                                   |
| :--------------------- | :--------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `siderWidth`           | `string`               | `'264px'`              | Desktop sidebar width                                                                                                                                         |
| `siderPosition`        | `'left' \| 'right'`    | `'left'`               | Sidebar placement on left or right                                                                                                                            |
| `headerOffset`         | `string`               | `'0px'`                | Top offset for sticky sidebar (such as `'64px'` beneath an external header)                                                                                   |
| `maxWidth`             | `string`               | `''`                   | Optional outer container max width (such as `'1440px'`)                                                                                                       |
| `minHeight`            | `string`               | `''`                   | Minimum container height (such as `'calc(100vh - 64px)'`)                                                                                                     |
| `stickyHeader`         | `boolean`              | `true`                 | Enables sticky top header                                                                                                                                     |
| `stickySider`          | `boolean`              | `true`                 | Enables sticky sidebar                                                                                                                                        |
| `bordered`             | `boolean`              | `true`                 | Renders `1px` hairline dividers between regions                                                                                                               |
| `mobileBreakpoint`     | `'sm' \| 'md' \| 'lg'` | `'lg'`                 | Breakpoint for stacking and hiding sidebar (`'sm'`: `640px`, `'md'`: `768px`, `'lg'`: `1024px`)                                                               |
| `hideSiderOnMobile`    | `boolean`              | `false`                | Hides the static sidebar below `mobileBreakpoint` for mobile drawer triggers                                                                                  |
| `siderAriaLabel`       | `string`               | `'Sidebar navigation'` | Accessible label for the `<aside>` sidebar                                                                                                                    |
| `siderPersistKey`      | `string`               | `''`                   | Key for persisting sidebar scroll across page navigations (emits sync pre-paint restore script and pins View Transition when set; strictly 0 B JS when empty) |
| `headerTransitionName` | `string`               | `''`                   | Custom `view-transition-name` for the header to prevent cross-fade flicker during MPA transitions                                                             |

> **Site-level shell tip**: To prevent horizontal layout shift when navigating between short and long pages, consider adding `html { scrollbar-gutter: stable; }` in your global CSS. Neither `LuLayout` nor `tokens.css` forces global `html` rules so host apps stay in full control.

## LuLayout Slots

| Slot            | Description                                                                            |
| :-------------- | :------------------------------------------------------------------------------------- |
| `#header`       | Top navigation area (pruned at build time when omitted)                                |
| `#sider-header` | Sticky non-scrolling top section inside the sidebar (pruned when omitted)              |
| `#sider`        | Main scrolling sidebar navigation area (pruned with `#sider-header` when both omitted) |
| `#default`      | Main content area                                                                      |
| `#footer`       | Footer area (pruned at build time when omitted)                                        |

## LuContainer Props

> Independent subpath export: `@vue-static-template/lulu/LuContainer.vue`.

| Name      | Type                                        | Default | Description                    |
| :-------- | :------------------------------------------ | :------ | :----------------------------- |
| `size`    | `'sm' \| 'md' \| 'lg' \| 'xl' \| 'full'`    | `'lg'`  | Max-width preset               |
| `padding` | `'none' \| 'sm' \| 'md' \| 'lg'`            | `'md'`  | Horizontal padding preset      |
| `as`      | `'div' \| 'section' \| 'main' \| 'article'` | `'div'` | Rendered semantic HTML element |

## LuContainer Slots

| Slot       | Description                     |
| :--------- | :------------------------------ |
| `#default` | Centered max-width body content |

## CSS Tokens

| Token                           | Default                      | Description                                             |
| :------------------------------ | :--------------------------- | :------------------------------------------------------ |
| `--lu-layout-header-bg`         | `var(--ui-page-bg, #ffffff)` | `LuLayout` header background color                      |
| `--lu-layout-sider-bg`          | `var(--ui-light, #f7f9fa)`   | `LuLayout` sidebar background color                     |
| `--lu-layout-footer-bg`         | `var(--ui-light, #f7f9fa)`   | `LuLayout` footer background color                      |
| `--lu-container-max-width`      | `1200px`                     | Overrides `LuContainer` max width                       |
| `--lu-container-padding`        | `24px`                       | Desktop horizontal padding (`sm`: `16px`, `lg`: `32px`) |
| `--lu-container-padding-mobile` | `16px`                       | Safe horizontal padding on mobile (`<= 640px`)          |
