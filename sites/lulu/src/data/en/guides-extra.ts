import type { EnLuluGuideEntry } from './guides.js'

export const enLuluExtraGuides: Record<string, EnLuluGuideEntry> = {
  icons: {
    title: 'Icons & Custom SVG',
    group: 'Guides',
    summary:
      'Statically inline 55+ built-in stroke icons with LuIcon (0 B JS) and extend with defineIcon(), registerIcons(), or default SVG slots.',
    markdownBody: `## Compile-Time On-Demand Inlining

\`LuIcon\` and \`@vue-static-template/lulu/utils/icons\` evaluate statically at build time: only icons referenced in your templates are inlined as native \`<svg><path /></svg>\` markup, leaving unused icons out of HTML and JS (**strictly 0 B JS**).

\`\`\`vue
<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuIcon name="zap" :size="18" />
  <LuButton variant="primary" icon="check">Save Settings</LuButton>
</template>
\`\`\`

See [LuIcon](./lu-icon.html) for the complete icon gallery, sizing scale, and semantic tones.

## Scoped Custom Icons: defineIcon()

Define project-specific \`24×24\` stroke path arrays with \`defineIcon()\` and pass them to \`:paths\`:

\`\`\`ts
import { defineIcon } from '@vue-static-template/lulu/utils/icons'

export const RocketIcon = defineIcon([
  'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2',
  'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2',
])
\`\`\`

## Global Registration & Autocomplete: registerIcons()

Register custom icon names once and augment \`LuCustomIconRegistry\` so \`LuButton\`, \`LuMenu\`, and \`LuAlert\` accept them with full TypeScript autocomplete:

\`\`\`ts
import { registerIcons } from '@vue-static-template/lulu/utils/icons'

registerIcons({
  'brand-logo': ['M4 12h16M12 4v16'],
})

declare module '@vue-static-template/lulu/utils/icons' {
  interface LuCustomIconRegistry {
    'brand-logo': true
  }
}
\`\`\`

## Raw SVG Slot

Pass any custom multi-color or non-\`24×24\` \`<svg>\` directly through \`LuIcon\`'s default slot:

\`\`\`vue
<LuIcon :size="20" label="Status dot">
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="8" r="5" />
  </svg>
</LuIcon>
\`\`\``,
  },
  composables: {
    title: 'Composables & Utilities',
    group: 'Guides',
    summary:
      'Reference for the 4 built-in composables (useTheme, useColorMode, useClipboard, useLightTip) and zero-reactivity ./utils/* DOM helpers.',
    markdownBody: `## Built-in Composables

All composables are imported on demand by subpath and share the single lightweight \`@vue-static-template/core/reactivity\` runtime:

| Subpath | Export | Best For |
| :--- | :--- | :--- |
| \`@vue-static-template/lulu/composables/useTheme\` | \`useTheme()\` | Auto/light/dark mode, accent presets, border radius, and density controls |
| \`@vue-static-template/lulu/composables/useColorMode\` | \`useColorMode()\` | Lightweight \`auto\` / \`light\` / \`dark\` switching without presets |
| \`@vue-static-template/lulu/composables/useClipboard\` | \`useClipboard()\` | Clipboard copy with automatic \`copied\` reset and fallback |
| \`@vue-static-template/lulu/composables/useLightTip\` | \`useLightTip()\` | Imperative top toast notifications from event handlers |

\`\`\`vue
<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { useClipboard } from '@vue-static-template/lulu/composables/useClipboard'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const { copied, copy } = useClipboard({ timeout: 1500 })
const tip = useLightTip()

async function handleCopy() {
  const ok = await copy('pnpm add @vue-static-template/lulu')
  tip.show(ok ? 'Install command copied' : 'Copy failed', ok ? 'success' : 'danger')
}
</script>

<template>
  <LuButton variant="primary" @click="handleCopy">
    {{ copied ? 'Copied' : 'Copy install command' }}
  </LuButton>
</template>
\`\`\`

## Zero-Reactivity DOM Utilities (\`./utils/*\`)

Keep pages strictly in the **0 B reactivity kernel** tier by importing pure DOM helpers directly:

| Subpath | Key Exports | Purpose |
| :--- | :--- | :--- |
| \`./utils/color-mode\` | \`buildColorModeInitScript()\`, \`bindColorModeToggle()\` | Anti-FOUC \`<head>\` script and vanilla color-mode toggle |
| \`./utils/theme\` | \`buildThemeInitScript()\`, \`LU_THEME_PRESETS\`, \`buildThemeCssSnippet()\` | Anti-FOUC script with preset restoration and CSS snippet builder |
| \`./utils/clipboard\` | \`copyText()\` | Standalone clipboard helper |
| \`./utils/light-tip\` | \`showLightTip()\` | Imperative toast without mounting a component |
| \`./utils/icons\` | \`LU_ICON_PATHS\`, \`defineIcon()\`, \`registerIcons()\` | Icon registry and custom path helpers |
| \`./utils/form-rules\` | \`required()\`, \`minLength()\`, \`pattern()\` | Declarative rule builders for [LuForm](./lu-form.html) |
| \`./utils/standard-schema\` | \`fromStandardSchema()\` | Bridge Zod, Valibot, or ArkType into \`LuForm\` |
| \`./utils/prose\` | \`bindProseEnhancements()\` | Opt-in copy buttons and lightbox for static Markdown |

For general storage, debounce/throttle, store hydration, and DOM observer composables, visit [Hooks Composables](../hooks/index.html).`,
  },
}
