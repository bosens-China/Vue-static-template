import { inspectSite as inspectSiteImpl } from './site.js'

/**
 * Programmatically inspects page bundles, reactivity tiers, and runtime attribution.
 * Also available via the dedicated `vite-plugin-vue-static/tools` sub-entry.
 */
export const inspectSite: typeof inspectSiteImpl = inspectSiteImpl
export type { InspectSiteOptions } from './site.js'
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
} from './types.js'
