/**
 * Programmatic site tooling sub-entry (`vite-plugin-vue-static/tools`).
 *
 * Exposes `checkSite` and `inspectSite` along with their option and result types
 * without coupling build plugins or SFC runtime imports to CLI/inspection utilities.
 */
import { checkSite as checkSiteImpl } from '../cli/check.js'
import { inspectSite as inspectSiteImpl } from '../dev/devtools/site.js'

/** Programmatically runs SFC static checks across a Vue Static Template project. */
export const checkSite: typeof checkSiteImpl = checkSiteImpl
export type { CheckSiteOptions, CheckSiteResult } from '../cli/check.js'

/** Programmatically inspects page bundles, reactivity tiers, and runtime attribution. */
export const inspectSite: typeof inspectSiteImpl = inspectSiteImpl
export type { InspectSiteOptions } from '../dev/devtools/site.js'
export type {
  ComponentInspection,
  ErasedBinding,
  PageInspection,
  PageRuntimeAttribution,
  ReactivityReason,
  ReactivityReasonCode,
  ReactivityTier,
  RuntimeAttributionStep,
  SiteInspection,
  SiteInspectionSummary,
} from '../dev/devtools/types.js'
