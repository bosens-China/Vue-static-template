import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { eslintDocs } from './advanced/eslint.js'
import { migrationAndTroubleshootingDocs } from './advanced/migration-and-troubleshooting.js'
import { runtimeDocs } from './advanced/runtime.js'
import { formattingDocs, typescriptDocs } from './advanced/tooling.js'
import { blogRecipeDocs } from './recipes/blog.js'
import { browserRecipeDocs } from './recipes/browser.js'
import { contentRecipeDocs } from './recipes/content.js'
import { deployRecipeDocs } from './recipes/deploy.js'
import { interactionRecipeDocs } from './recipes/interaction.js'
import { navRecipeDocs } from './recipes/nav.js'
import { aiDocs } from './guide/ai.js'
import { buildAndPerfDocs } from './guide/build-and-perf.js'
import { gettingStartedDocs } from './guide/getting-started.js'
import { sfcSyntaxDocs } from './guide/sfc-syntax.js'
import { staticSearchDocs } from './guide/static-search.js'
import { stylesAndRoutingDocs } from './guide/styles-and-routing.js'

export const docArticles: DocEntry[] = [
  ...gettingStartedDocs,
  ...aiDocs,
  ...sfcSyntaxDocs,
  ...stylesAndRoutingDocs,
  ...buildAndPerfDocs,
  ...navRecipeDocs,
  ...blogRecipeDocs,
  ...contentRecipeDocs,
  ...staticSearchDocs,
  ...interactionRecipeDocs,
  ...browserRecipeDocs,
  ...deployRecipeDocs,
  ...migrationAndTroubleshootingDocs,
  ...typescriptDocs,
  ...eslintDocs,
  ...formattingDocs,
  ...runtimeDocs,
]

export const docsNavGroups = buildNavGroups(docArticles)
