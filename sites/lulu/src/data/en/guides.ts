import { enLuluExtraGuides } from './guides-extra.js'

export interface EnLuluGuideEntry {
  readonly title: string
  readonly group: string
  readonly summary: string
  readonly markdownBody: string
}

export const enLuluGuides: Record<string, EnLuluGuideEntry> = {
  'getting-started': {
    title: 'Quick Start',
    group: 'Guides',
    summary:
      'Install @vue-static-template/lulu, load tokens.css, and import 54 zero-VDOM Vue 3 SFC components on demand by subpath.',
    markdownBody: `## Introduction

**LuLu Static** (\`@vue-static-template/lulu\`) is the official zero-VDOM component library for \`vite-plugin-vue-static\`. Rebuilt on LuLu UI (Edge) visual and interaction semantics, it ships **54 exported components** across 8 categories (Basic, Layout, Navigation, Form, Content & Docs, Data & Marketing, Overlay, and Feedback).

- **Zero VDOM runtime**: No \`vue\` runtime package required. Static components compile to **0 B JS**, and interactive components compile to fine-grained native DOM bindings.
- **Exact subpath imports**: Import individual \`.vue\` SFCs through \`package.json#exports\`. Unused components, icons, and styles never enter your build output.
- **Native CSS design tokens**: Zero Tailwind, UnoCSS, or CSS preprocessor dependency. Light and dark modes and local token overrides work out of the box.

> If you have not set up \`vite-plugin-vue-static\` yet, see [Quick Start](../framework/docs/quick-start.html) and [SFC Syntax Constraints](../framework/docs/syntax.html) first.

## Installation

Install the library in a project configured with \`vite-plugin-vue-static\` (\`>= 0.23.0\`):

\`\`\`bash
pnpm add @vue-static-template/lulu
\`\`\`

The package declares \`vite-plugin-vue-static\` as a peer dependency and bundles only \`async-validator\` for form validation. No extra \`vue\` or CSS plugin is needed.

## Load Tokens & Import Components

Import \`tokens.css\` once in your root layout (for example \`src/pages/layout.vue\`), then import only the components each page needs by subpath:

\`\`\`vue
<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
</script>

<template>
  <LuSpace size="md" align="center">
    <LuButton variant="primary" icon="zap">Start Build</LuButton>
    <LuPopover title="Deploy now?" :confirm="true" confirm-variant="primary">
      <template #trigger>
        <LuButton variant="default">Confirm Popover</LuButton>
      </template>
    </LuPopover>
  </LuSpace>
</template>
\`\`\`

> Under Vite's default \`build.cssCodeSplit: true\`, importing \`@vue-static-template/lulu/tokens.css\` in your root layout extracts it cleanly into the shared \`assets/css/common-[hash].css\` with 0 B JS.

## Automatic Zero-VDOM Tiering

You do not need server/client directives. The compiler automatically classifies each component based on whether it uses client-side reactive state:

| Compilation Tier | Representative Components | Output Profile |
| :--- | :--- | :--- |
| Static (0 B JS) | \`LuButton\`, \`LuIcon\`, \`LuTag\`, \`LuKbd\`, \`LuAvatar\`, \`LuBadge\`, \`LuDivider\`, \`LuCard\`, \`LuSpace\`, \`LuContainer\`, \`LuGrid\`, \`LuLayout\`, \`LuScrollbar\`, \`LuConfigProvider\`, \`LuMenu\`, \`LuPager\`, \`LuCollapse\`, \`LuRadio\`, \`LuCheckbox\`, \`LuProse\`, \`LuSteps\`, \`LuCompare\`, \`LuTimeline\`, \`LuStatistic\`, \`LuMarquee\` | Semantic HTML and scoped CSS only with no \`<script>\`. Accordions, radios, and checkboxes lean on native \`<details name>\` and \`<input>\`. |
| Fine-grained interactive | \`LuPagination\`, \`LuTab\`, \`LuDialog\`, \`LuDrawer\`, \`LuPopover\`, \`LuSegmented\`, \`LuDrop\`, \`LuSwitch\`, \`LuInput\`, \`LuSelect\`, \`LuTable\`, \`LuForm\`, \`LuCommand\`, \`LuToc\`, \`LuBackTop\` | Compiled to direct DOM bindings. Dialogs, drawers, and popovers use native \`<dialog>\` and Popover API Top Layer, sharing the lightweight signal core on demand. |

## Next Steps

- [Theming & Typography](./theming.html): Learn the three-layer CSS token system, dark mode, \`buildThemeInitScript()\`, \`LuConfigProvider\`, and \`prose.css\`.
- [Icons & Custom SVG](./icons.html): Tree-shaken built-in icons, \`defineIcon()\`, and \`registerIcons()\`.
- [Composables & Utilities](./composables.html): Explore \`useTheme\`, \`useColorMode\`, \`useClipboard\`, \`useLightTip\`, and zero-reactivity DOM utils.
- [Building Zero-VDOM Component Libraries](../framework/docs/components.html): Read how to author custom components with the same compile-time model.`,
  },
  theming: {
    title: 'Theming & Typography',
    group: 'Guides',
    summary:
      'Three-layer native CSS design tokens (--ui-* to --lu-*), auto/light/dark color modes, lightweight useColorMode(), buildThemeInitScript(), LuConfigProvider, and prose.css.',
    markdownBody: `## Three-Layer CSS Design Tokens

All 54 components read from three layers of native CSS custom properties so global theming and local overrides work through plain CSS inheritance (**0 B JS**):

\`\`\`text
Layer 1 · Global Tokens (--ui-*)      Brand palette, semantic colors, radii, control height, font size, spacing, timing
   ↓ CSS inheritance & var()
Layer 2 · Semantic Tokens (--ui-*)    Canvas & overlay surfaces, heading/body/muted ink, borders, focus ring, selected state
   ↓ var(--lu-xxx, var(--ui-yyy, fallback))
Layer 3 · Component Tokens (--lu-*)   Per-component size, radius, padding, and surface overrides
\`\`\`

- **Override \`--ui-*\`**: Updates brand color, radius, control height, and dark surfaces across every component at once.
- **Override \`--lu-*\`**: Adjusts only one component (for example \`--lu-button-radius: 999px\` for pill buttons without affecting inputs).
- **Derived variables**: \`--ui-focus-ring\` and \`--ui-list-selected\` derive from \`--ui-blue\` on \`:root\` and \`html.dark\`. For scoped subtrees with a different brand color, use \`<LuConfigProvider primary-color="...">\` so derived tokens update together.

## Auto / Light / Dark Mode with useTheme()

\`useTheme()\` defaults to **\`auto\`** (following system preference), supports \`auto\` / \`light\` / \`dark\`, mirrors state onto \`<html>\` via \`class="dark"\`, \`data-theme\`, \`data-lu-theme\`, and \`data-theme-mode\`, and persists under \`localStorage\` key \`lulu-theme-mode\`.

\`\`\`vue
<script setup lang="ts">
import { useTheme } from '@vue-static-template/lulu/composables/useTheme'
import type { LuThemeMode } from '@vue-static-template/lulu/types'

const { mode, isDark, setMode, toggleDark, toggleMode, selectPreset, setRadius, resetTheme } =
  useTheme()

function switchMode(next: LuThemeMode) {
  setMode(next)
}
</script>

<template>
  <button type="button" @click="toggleDark">
    Toggle theme ({{ isDark ? 'Dark' : 'Light' }})
  </button>
  <button type="button" @click="toggleMode">Mode: {{ mode }}</button>
  <button type="button" @click="switchMode('auto')">System</button>
</template>
\`\`\`

| Name | Type | Description |
| :--- | :--- | :--- |
| \`mode\` | \`Ref<LuThemeMode>\` | Active mode (\`'auto' \\| 'light' \\| 'dark'\`) |
| \`isDark\` | \`ComputedRef<boolean>\` | Whether dark mode is currently effective |
| \`setMode\` | \`(next: LuThemeMode) => void\` | Switch to a specific theme mode |
| \`toggleDark\` | \`() => void\` | Flip immediately between \`light\` and \`dark\` |
| \`toggleMode\` | \`() => void\` | Cycle through \`auto -> light -> dark\` |
| \`selectPreset\` | \`(presetId: string) => void\` | Apply a built-in brand preset (\`'lulu-blue'\`, \`'emerald'\`, \`'indigo'\`) |
| \`setRadius\` | \`(px: number) => void\` | Update global base radius \`--ui-radius\` |
| \`resetTheme\` | \`() => void\` | Clear custom overrides and reset to \`auto\` |

## Zero-Flash Hydration: buildThemeInitScript()

To prevent a flash of light theme before scripts load on static multi-page sites, inject \`buildThemeInitScript()\` (or \`buildColorModeInitScript()\`) into every page's \`<head>\` via Vite \`transformIndexHtml\`:

\`\`\`ts
import { defineConfig, type Plugin } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { buildThemeInitScript } from '@vue-static-template/lulu/utils/theme'

function injectThemeInitScript(): Plugin {
  return {
    name: 'site-theme-init',
    transformIndexHtml() {
      return [{ tag: 'script', children: buildThemeInitScript(), injectTo: 'head' }]
    },
  }
}

export default defineConfig({
  plugins: [injectThemeInitScript(), vueStatic()],
})
\`\`\`

## Global CSS Overrides & Core Tokens

Load your custom stylesheet after \`@vue-static-template/lulu/tokens.css\` to customize your brand with **0 B JS**:

| Token | Light Default | Dark Default | Purpose |
| :--- | :--- | :--- | :--- |
| \`--ui-blue\` | \`#2a80eb\` | \`#3b82f6\` | Brand accent for primary buttons, links, active states, and focus highlights |
| \`--ui-dark-blue\` | \`#0057c3\` | \`#60a5fa\` | Hover and active brand accent |
| \`--ui-green\` | \`#1cad70\` | \`#22c55e\` | Success semantic color |
| \`--ui-orange\` | \`#f59b00\` | \`#f59e0b\` | Warning semantic color |
| \`--ui-red\` | \`#eb4646\` | \`#ef4444\` | Danger and error semantic color |
| \`--ui-page-bg\` | \`#ffffff\` | \`#09090b\` | Root page canvas background |
| \`--ui-white\` | \`#ffffff\` | \`#111113\` | Surface background for cards, drawers, dialogs, and controls |
| \`--ui-light\` | \`#f7f9fa\` | \`#131316\` | Subtle surface for sidebars and table headers |
| \`--ui-heading\` | \`#1e2433\` | \`#fafafa\` | Heading and emphasis text color |
| \`--ui-dark\` | \`#4c5161\` | \`#d4d4d8\` | Default body text color |
| \`--ui-border\` | \`#d0d0d5\` | \`#27272a\` | Primary control and container border |
| \`--ui-radius\` | \`4px\` | inherited | Global base border radius |

## Local Overrides: LuConfigProvider & prose.css

\`<LuConfigProvider>\` writes inline CSS variables and \`data-lu-theme\` directly on its wrapper element (**strictly 0 B JS**). See [LuConfigProvider](./lu-config-provider.html) for scoped theme and density examples.

For Markdown documentation sites and blogs, import \`@vue-static-template/lulu/prose.css\` alongside [LuProse](./lu-prose.html), [LuCodeBlock](./lu-code-block.html), [LuToc](./lu-toc.html), and [LuPager](./lu-pager.html).`,
  },
  ...enLuluExtraGuides,
}
