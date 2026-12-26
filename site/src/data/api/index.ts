import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { coreApiDoc } from './core.js'
import { macrosApiDoc } from './macros.js'
import { markdownApiDoc } from './markdown.js'
import { nodeApiDoc } from './node.js'
import { apiDiagnosticsDoc } from './sections/diagnostics.js'
import { apiOverviewDoc } from './sections/overview.js'
import { useApiDoc } from './use/index.js'
import { vitePluginApiDoc } from './vite-plugin.js'

const useApiCompatDoc: DocEntry = {
  ...useApiDoc,
  sections: useApiDoc.sections.map((section, index) =>
    index === 0
      ? {
          ...section,
          tip: {
            title: 'Hooks 独立频道已上线',
            body: '`@vue-static-template/use` 现已拆分为独立的 Hooks 频道（`/use/overview`、`/use/state-and-async`、`/use/store` 与 `/use/dom`），便于按专题快速检索；本页继续作为完整单页参考保留，确保既有链接不中断。',
            variant: 'accent',
          },
        }
      : section,
  ),
}

export const apiEntries: DocEntry[] = [
  apiOverviewDoc,
  macrosApiDoc,
  vitePluginApiDoc,
  markdownApiDoc,
  apiDiagnosticsDoc,
  useApiCompatDoc,
  nodeApiDoc,
  coreApiDoc,
]

export const apiNavGroups = buildNavGroups(apiEntries.filter((entry) => entry.slug !== 'use'))
