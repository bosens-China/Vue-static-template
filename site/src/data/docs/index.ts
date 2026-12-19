import { buildNavGroups, type DocEntry } from '../doc-types'
import { migrationAndTroubleshootingDocs } from './advanced/migration-and-troubleshooting'
import { runtimeDocs } from './advanced/runtime'
import { toolingDocs } from './advanced/tooling'
import { aiDocs } from './guide/ai'
import { buildAndPerfDocs } from './guide/build-and-perf'
import { gettingStartedDocs } from './guide/getting-started'
import { sfcSyntaxDocs } from './guide/sfc-syntax'
import { stylesAndRoutingDocs } from './guide/styles-and-routing'

export const docArticles: DocEntry[] = [
  ...gettingStartedDocs,
  ...aiDocs,
  ...sfcSyntaxDocs,
  ...stylesAndRoutingDocs,
  ...buildAndPerfDocs,
  ...migrationAndTroubleshootingDocs,
  ...toolingDocs,
  ...runtimeDocs,
]

export const docsNavGroups = buildNavGroups(docArticles)
