/**
 * Pure zero-runtime TypeScript types barrel for `@vue-static-template/lulu` (LuLu Static).
 *
 * Importing from `@vue-static-template/lulu/types` emits 0 B of JavaScript at build time,
 * never references `.vue` files (safe for standalone `tsc --noEmit` without `vue-tsc`),
 * and exposes shared primitives, config/theme types, composable types, utility
 * contracts, and component option/item interfaces in one place.
 */

import type { LuIconName } from './utils/icons.js'

export type LuSize = 'sm' | 'md' | 'lg'
export type LuSemanticVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger'

export type {
  LuBuiltinIconName,
  LuCustomIconName,
  LuCustomIconRegistry,
  LuIconDefinition,
  LuIconName,
} from './utils/icons.js'

export type {
  LuConfigDensity,
  LuConfigMotion,
  LuConfigOptions,
  LuConfigTheme,
} from './utils/config.js'

export type { LuThemeMode, LuThemePreset, ThemeConfig } from './utils/theme.js'
export type {
  ApplyColorModeOptions,
  BindColorModeToggleOptions,
  LuColorMode,
  LuColorModeSyncDetail,
  LuResolvedColorMode,
} from './utils/color-mode.js'

export type { LightTipType, LuLightTipVariant } from './utils/light-tip.js'
export type { UseClipboardOptions } from './composables/useClipboard.js'
export type {
  LuTocHeading,
  LuTocHeadingPosition,
  LuTocInputItem,
  LuTocItem,
  LuTocNormalizeOptions,
  LuTocResolveContext,
  LuTocScrollSpyOptions,
} from './utils/toc.js'

export type {
  LuTableColumn,
  PaginatedRowsResult,
  SortOrder,
  TableFilterSortOptions,
} from './utils/table.js'

export type { PaginatedSlice, PaginationItem, PaginationModel } from './utils/pagination.js'

export type {
  FieldValidationResult,
  FieldValidationRule,
  FormFieldValue,
  FormValidationResult,
} from './utils/validate.js'

export type {
  LuFormRule,
  LuFormRules,
  LuFormRuleTrigger,
  LuFormRuleType,
  LuFormRuleValidator,
  LuFormRuleValidatorResult,
} from './utils/form-rules.js'

export type {
  LuStandardIssue,
  LuStandardResult,
  LuStandardSchema,
  StandardSchemaValidationResult,
} from './utils/standard-schema.js'

export interface LuBreadcrumbItem {
  label: string
  href?: string
}

export type LuMobileBreakpoint = 'sm' | 'md' | 'lg'

export interface LuLayoutProps {
  siderWidth?: string
  siderPosition?: 'left' | 'right'
  headerOffset?: string
  maxWidth?: string
  stickyHeader?: boolean
  stickySider?: boolean
  bordered?: boolean
  minHeight?: string
  siderAriaLabel?: string
  hideSiderOnMobile?: boolean
  mobileBreakpoint?: LuMobileBreakpoint
  siderPersistKey?: string
  headerTransitionName?: string
}

export interface LuCheckboxOption {
  readonly value: string
  readonly label: string
  readonly disabled?: boolean
}

export interface LuRadioOption {
  readonly value: string
  readonly label: string
  readonly disabled?: boolean
}

export interface LuSelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface LuSegmentedOption {
  readonly value: string
  readonly label: string
  readonly icon?: LuIconName
  readonly disabled?: boolean
}

export interface LuDropItem {
  value: string
  label: string
  hint?: string
  disabled?: boolean
}

export interface LuTabItem {
  key: string
  label: string
  disabled?: boolean
}

export type LuCommandTriggerVariant = 'default' | 'ghost'

export interface LuCommandItem {
  id: string
  title: string
  subtitle?: string
  group: string
  href?: string
  keywords?: string
}

export type LuMenuVariant = 'default' | 'tree'

export interface LuMenuItem {
  label: string
  href: string
  active?: boolean
  badge?: string
  icon?: LuIconName
  external?: boolean
  disabled?: boolean
  prerender?: boolean | 'eager' | 'hover'
}

export interface LuMenuGroup {
  title?: string
  open?: boolean
  count?: number
  items: readonly LuMenuItem[]
}

export interface LuMenuProps {
  mode?: 'vertical' | 'horizontal'
  variant?: LuMenuVariant
  collapsible?: boolean
  defaultOpen?: boolean
  showCount?: boolean
  groups?: readonly LuMenuGroup[]
  items?: readonly LuMenuItem[]
  activeHref?: string
  ariaLabel?: string
}

export interface LuPagerLink {
  title: string
  href: string
  label?: string
  description?: string
}

export type LuStepStatus = 'wait' | 'process' | 'finish' | 'error'
export type LuStepsVariant = 'default' | 'plain'
export type LuStepsBadgeAppearance = 'subtle' | 'plain'

export interface LuStepItem {
  readonly title: string
  readonly description?: string
  readonly badge?: string
  readonly status?: LuStepStatus
  readonly icon?: LuIconName
}

export type LuCompareTone = 'positive' | 'negative' | 'neutral'

export interface LuCompareColumn {
  readonly title: string
  readonly badge?: string
  readonly tone?: LuCompareTone
  readonly items?: readonly string[]
}

export type LuTimelineVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger'
export type LuTimelineAppearance = 'default' | 'plain'
export type LuTimelineBadgeAppearance = 'subtle' | 'plain'

export interface LuTimelineItem {
  readonly time?: string
  readonly title: string
  readonly description?: string
  readonly badge?: string
  readonly variant?: LuTimelineVariant
  readonly href?: string
}

export type LuStatisticVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger'
export type LuStatisticTrend = 'up' | 'down' | 'neutral'
export type LuStatisticAppearance = 'card' | 'subtle' | 'plain'
export type LuStatisticTrendAppearance = 'subtle' | 'plain'

export interface LuCarouselSlide {
  readonly title?: string
  readonly description?: string
  readonly badge?: string
  readonly image?: string
  readonly alt?: string
  readonly href?: string
  readonly meta?: string
}

export interface LuMarqueeItem {
  readonly label: string
  readonly subtitle?: string
  readonly badge?: string
  readonly icon?: LuIconName
  readonly href?: string
}
