/**
 * Programmatic site tooling sub-entry (`vite-plugin-vue-static/tools`).
 *
 * Exposes `checkSite`, `inspectSite`, and (deprecated) `typecheckSite` along
 * with their option and result types without coupling build plugins or SFC
 * runtime imports to CLI/inspection utilities.
 */
import { checkSite as checkSiteImpl } from '../cli/check.js'
import { typecheckSite as typecheckSiteImpl } from '../cli/typecheck.js'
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

/**
 * Programmatically runs shadow-file typechecking for a Vue Static Template project.
 *
 * @deprecated Prefer native tsc with TypeScript 7.1 Content Mapper (`"contentMappers": [{ "package": "vite-plugin-vue-static" }]`).
 */
export const typecheckSite: typeof typecheckSiteImpl = typecheckSiteImpl
export type { TypecheckSiteOptions, TypecheckSiteResult } from '../cli/typecheck.js'
