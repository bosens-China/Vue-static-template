export { enLuluGuides, type EnLuluGuideEntry } from './lulu-guides.js'

export interface EnLuluComponentMetaEntry {
  title: string
  summary: string
  tierLabel: string
}

export const enLuluUi = {
  title: 'LuLu UI',
  metaTitle: 'LuLu UI · Vue Static Template',
  metaDescription:
    'Browse 51 component docs covering 54 zero-VDOM Vue 3 SFC exports across 8 categories with live demos, API tables, and CSS design tokens.',
  description:
    'Official zero-VDOM Vue 3 SFC component library for vite-plugin-vue-static. Static components emit strictly 0 B JS, interactive components compile to direct DOM bindings, and three-layer CSS tokens drive light and dark themes.',
  quickStartCta: 'Quick Start',
  themingCta: 'Theming & Typography',
  searchPlaceholder: 'Filter components by name or keyword...',
  searchAriaLabel: 'Filter component overview',
  filterAriaLabel: 'Filter components by category',
  allLabel: 'All',
  emptyTitle: 'No matching components',
  emptyDescription: 'Clear your search query or press ⌘K to search the full site.',
  sidebarTitle: 'LuLu UI',
  sidebarOverviewLabel: 'Overview',
  sidebarGuidesGroup: 'Guides',
  navGuides: 'Guides',
  navComponents: 'Components',
  pagerPrev: 'Previous',
  pagerNext: 'Next',
  zhOnlyNoticeTitle: 'Detailed reference is currently in Chinese',
  zhOnlyNoticeBody:
    'This component page renders its interactive demos and API tables from the Chinese source. Switch to the Chinese version if you want the full localized prose.',
  zhOnlyLinkLabel: 'View Chinese documentation',
} as const

export const enLuluCategoryLabels: Record<string, string> = {
  基础: 'Basic',
  布局: 'Layout',
  导航: 'Navigation',
  表单: 'Form',
  内容与文档: 'Content & Docs',
  数据与营销: 'Data & Marketing',
  浮层: 'Overlay',
  反馈: 'Feedback',
}

export const enLuluComponentMeta: Record<string, EnLuluComponentMetaEntry> = {
  'lu-alert': {
    title: 'Alert',
    tierLabel: '0 B JS',
    summary:
      'Thin-bordered semantic banner supporting info, success, warning, and danger states with icons and trailing actions.',
  },
  'lu-avatar': {
    title: 'Avatar',
    tierLabel: '0 B JS',
    summary:
      'Zero-runtime user avatar with image, smart initials fallback, built-in icon, circle/square shapes, and status dot.',
  },
  'lu-back-top': {
    title: 'Back Top',
    tierLabel: 'Interactive',
    summary:
      'Lightweight floating back-to-top button that reveals after scrolling and respects prefers-reduced-motion.',
  },
  'lu-badge': {
    title: 'Badge',
    tierLabel: '0 B JS',
    summary:
      'Zero-runtime count and dot badge with max capping (99+), attachment positioning, and standalone inline mode.',
  },
  'lu-breadcrumb': {
    title: 'Breadcrumb',
    tierLabel: '0 B JS',
    summary:
      'Semantic navigation trail with custom separators and aria-current="page" on the final item.',
  },
  'lu-button': {
    title: 'Button',
    tierLabel: '0 B JS',
    summary:
      'Modern LuLu Edge button supporting 7 semantic variants, built-in icons, icon-only mode, loading state, and link switching.',
  },
  'lu-card': {
    title: 'Card',
    tierLabel: '0 B JS',
    summary:
      'Single-layer bordered container with cover media, icon/badge, full-card link, header actions, four paddings, and footer slot.',
  },
  'lu-carousel': {
    title: 'Carousel',
    tierLabel: 'Interactive',
    summary:
      'Native CSS scroll-snap carousel with arrows, dot sync, keyboard navigation, multi-column view, and hover-paused autoplay.',
  },
  'lu-checkbox': {
    title: 'Checkbox',
    tierLabel: '0 B JS',
    summary:
      'Pure CSS styled checkbox supporting indeterminate state, disabled state, and LuForm minimum-selection validation.',
  },
  'lu-code-block': {
    title: 'Code Block',
    tierLabel: 'Interactive',
    summary:
      'Dual-theme Shiki syntax block container with one-click copy, prefix label, CSS line numbers, and max-height scrolling.',
  },
  'lu-collapse': {
    title: 'Collapse',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS accordion built on native <details>/<summary> with details[name] exclusivity and keyboard accessibility.',
  },
  'lu-command': {
    title: 'Command Palette',
    tierLabel: 'Interactive',
    summary:
      'Global ⌘K search modal on native <dialog> Top Layer with combobox semantics and multi-instance shortcut safety.',
  },
  'lu-compare': {
    title: 'Compare Card',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS two-column comparison card with WCAG AA positive/negative themes and customizable #left and #right slots.',
  },
  'lu-config-provider': {
    title: 'Config Provider',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS CSS variable cascade container for theme mode, primary color, border radius, and control density overrides.',
  },
  'lu-demo-block': {
    title: 'Demo Block',
    tierLabel: 'Interactive',
    summary:
      'Documentation showcase wrapper with collapsible source drawer, one-click copy, badges, and #actions / #code slots.',
  },
  'lu-dialog': {
    title: 'Dialog',
    tierLabel: 'Interactive',
    summary:
      'Accessible modal built on native <dialog> with three sizes, danger confirm variant, custom trigger, and backdrop dismissal.',
  },
  'lu-divider': {
    title: 'Divider',
    tierLabel: '0 B JS',
    summary:
      'Pure CSS divider supporting horizontal/vertical orientation, solid/dashed/dotted lines, and aligned text labels.',
  },
  'lu-drawer': {
    title: 'Drawer',
    tierLabel: 'Interactive',
    summary:
      'Side sheet built on native <dialog> Top Layer with left/right placement, three widths, Esc close, and backdrop dismiss.',
  },
  'lu-drop': {
    title: 'Dropdown',
    tierLabel: 'Interactive',
    summary:
      'Secondary action menu with three sizes, custom triggers, arrow/Home/End keyboard navigation, and outside-click close.',
  },
  'lu-empty': {
    title: 'Empty State',
    tierLabel: '0 B JS',
    summary:
      'Placeholder for empty data or zero search results with icon container, title, description, and action slot.',
  },
  'lu-form': {
    title: 'Form & Validation',
    tierLabel: 'Interactive',
    summary:
      'Unified form system pairing async-validator and Standard Schema validation with 0 B JS LuFormItem layout wrappers.',
  },
  'lu-grid': {
    title: 'Grid',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS responsive CSS Grid container with multi-breakpoint columns and auto-fit sizing to avoid horizontal overflow.',
  },
  'lu-icon': {
    title: 'Icon',
    tierLabel: '0 B JS',
    summary:
      '55+ curated SVG icons statically inlined on demand with defineIcon, custom paths, default slot, and TypeScript hints.',
  },
  'lu-image': {
    title: 'Image & Lightbox',
    tierLabel: '0 B JS',
    summary:
      'Responsive image and caption wrapper with aspect ratio cropping, radius, and opt-in native dialog lightbox preview.',
  },
  'lu-input': {
    title: 'Input & Textarea',
    tierLabel: 'Interactive',
    summary:
      'Single-line input and multiline textarea with v-model, clear button, three sizes, character limit, and invalid state.',
  },
  'lu-kbd': {
    title: 'Kbd',
    tierLabel: '0 B JS',
    summary:
      'Semantic native <kbd> shortcut badge with subtle keycap depth in sm and md sizes for command palettes and hints.',
  },
  'lu-layout': {
    title: 'Layout & Container',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS page skeleton (LuLayout) and centered max-width wrapper (LuContainer) with five presets and auto-collapsing slots.',
  },
  'lu-light-tip': {
    title: 'Light Tip',
    tierLabel: 'Interactive',
    summary:
      'Top floating toast notification supporting both declarative triggers and the imperative useLightTip() composable.',
  },
  'lu-loading': {
    title: 'Loading',
    tierLabel: '0 B JS',
    summary:
      'Pure CSS spinner and optional container overlay in three sizes with accessible role="status" announcements.',
  },
  'lu-marquee': {
    title: 'Marquee',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS CSS @keyframes seamless scroller with hover pause, edge fades, duplicate-track a11y, and reduced-motion support.',
  },
  'lu-menu': {
    title: 'Menu',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS vertical and horizontal navigation menu with groups, icons, badges, external links, and aria-current="page".',
  },
  'lu-pager': {
    title: 'Pager',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS previous/next article cards with responsive stacking and eager prerender hints on the next link.',
  },
  'lu-pagination': {
    title: 'Pagination',
    tierLabel: 'Interactive',
    summary:
      'Standalone pagination control with automatic clamping, ellipsis ranges, page-size control, and total count.',
  },
  'lu-popover': {
    title: 'Popover',
    tierLabel: 'Interactive',
    summary:
      'Lightweight popover on native HTML popover="auto" with Top Layer rendering, light dismiss, and popconfirm mode.',
  },
  'lu-progress': {
    title: 'Progress',
    tierLabel: '0 B JS',
    summary:
      'Styled native HTML <progress> bar with semantic tones, label, and tabular-nums percentage readout.',
  },
  'lu-prose': {
    title: 'Prose',
    tierLabel: '0 B JS',
    summary:
      'Zero-dependency Markdown typography wrapper scoping .lu-prose / .md-prose with opt-in copy buttons and image lightbox.',
  },
  'lu-radio': {
    title: 'Radio',
    tierLabel: '0 B JS',
    summary:
      'Pure CSS animated radio button preserving native name exclusivity and arrow-key navigation.',
  },
  'lu-range': {
    title: 'Range',
    tierLabel: 'Interactive',
    summary:
      'Styled native <input type="range"> slider with active progress track and live tabular-nums value display.',
  },
  'lu-scrollbar': {
    title: 'Scrollbar',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS slim scrollbar wrapper adapting to light and dark tokens while preserving native wheel and touch inertia.',
  },
  'lu-segmented': {
    title: 'Segmented',
    tierLabel: 'Interactive',
    summary:
      'Radio-backed segmented switcher with arrow-key support, icons, disabled options, and full-width mode.',
  },
  'lu-select': {
    title: 'Select',
    tierLabel: 'Interactive',
    summary:
      'Enhanced native <select> control preserving mobile system pickers and full keyboard accessibility.',
  },
  'lu-space': {
    title: 'Space',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS horizontal/vertical spacing wrapper replacing boilerplate flex + gap rules and inheriting LuConfigProvider spacing.',
  },
  'lu-statistic': {
    title: 'Statistic',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS metric card with tabular-nums alignment, semantic trend badges, and #prefix, #suffix, and #footer slots.',
  },
  'lu-steps': {
    title: 'Steps',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS semantic <ol> step guide supporting vertical/horizontal layouts, numbered dots, custom icons, and badges.',
  },
  'lu-switch': {
    title: 'Switch',
    tierLabel: 'Interactive',
    summary:
      'Instant toggle control with role="switch" semantics, smooth thumb transition, and optional state labels.',
  },
  'lu-tab': {
    title: 'Tabs',
    tierLabel: 'Interactive',
    summary:
      'Items-driven tabs with dynamic slots, v-model binding, line/card/pill variants, and keyboard navigation.',
  },
  'lu-table': {
    title: 'Table',
    tierLabel: 'Interactive',
    summary:
      'Integrated data table with loading overlay, empty skeleton, toolbar header, and built-in pagination.',
  },
  'lu-tag': {
    title: 'Tag',
    tierLabel: '0 B JS',
    summary:
      'Restrained semantic status and category badge supporting subtle, outline, and solid surfaces with optional icons.',
  },
  'lu-timeline': {
    title: 'Timeline',
    tierLabel: '0 B JS',
    summary:
      'Zero-JS semantic <ol> timeline for changelogs, archives, and roadmaps with colored dots and compact mode.',
  },
  'lu-tips': {
    title: 'Tooltip',
    tierLabel: '0 B JS',
    summary:
      'Pure CSS hover and focus-visible tooltip in four placements with zero JavaScript runtime.',
  },
  'lu-toc': {
    title: 'Table of Contents',
    tierLabel: 'Interactive',
    summary:
      'Scroll-spy table of contents with hash sync on desktop that collapses into native <details> on narrow screens.',
  },
}
