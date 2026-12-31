import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { componentLibraryDocs } from './advanced/migration-and-troubleshooting.js'
import { oxlintDocs } from './advanced/oxlint.js'
import { runtimeDocs } from './advanced/runtime.js'
import { formattingDocs, typescriptDocs } from './advanced/tooling.js'
import { troubleshootingDoc } from './advanced/troubleshooting.js'
import { aiDocs } from './guide/ai.js'
import { buildAndPerfDocs } from './guide/build-and-perf.js'
import { gettingStartedDocs } from './guide/getting-started.js'
import { sfcSyntaxDocs } from './guide/sfc-syntax.js'
import { stylesAndRoutingDocs } from './guide/styles-and-routing.js'
import { browserRecipeDocs } from './recipes/browser.js'
import { contentRecipeDocs } from './recipes/content.js'
import { deployRecipeDocs } from './recipes/deploy.js'
import { interactionRecipeDocs } from './recipes/interaction.js'
import { blogRecipeDocs, navRecipeDocs } from './recipes/nav-and-blog.js'
import { staticSearchDocs } from './recipes/static-search.js'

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
  ...typescriptDocs,
  ...oxlintDocs,
  ...formattingDocs,
  ...componentLibraryDocs,
  ...runtimeDocs,
  troubleshootingDoc,
]

export const docsNavGroups = buildNavGroups(docArticles)
