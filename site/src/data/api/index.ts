import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { coreApiDoc } from './core.js'
import { macrosApiDoc } from './macros.js'
import { markdownApiDoc } from './markdown.js'
import { nodeApiDoc } from './node.js'
import { apiDiagnosticsDoc } from './sections/diagnostics.js'
import { apiOverviewDoc } from './sections/overview.js'
import { useApiDoc } from './use/index.js'
import { vitePluginApiDoc } from './vite-plugin.js'

export const apiEntries: DocEntry[] = [
  apiOverviewDoc,
  macrosApiDoc,
  vitePluginApiDoc,
  markdownApiDoc,
  apiDiagnosticsDoc,
  useApiDoc,
  nodeApiDoc,
  coreApiDoc,
]

export const apiNavGroups = buildNavGroups(apiEntries)
