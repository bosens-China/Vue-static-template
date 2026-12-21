import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { migrationAndTroubleshootingDocs } from './advanced/migration-and-troubleshooting.js'
import { runtimeDocs } from './advanced/runtime.js'
import { toolingDocs } from './advanced/tooling.js'
import { aiDocs } from './guide/ai.js'
import { buildAndPerfDocs } from './guide/build-and-perf.js'
import { gettingStartedDocs } from './guide/getting-started.js'
import { sfcSyntaxDocs } from './guide/sfc-syntax.js'
import { stylesAndRoutingDocs } from './guide/styles-and-routing.js'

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
