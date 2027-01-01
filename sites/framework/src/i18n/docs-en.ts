import { docArticles } from '../data/docs/index.js'
import { buildNavGroups, type DocEntry } from '../data/doc-types.js'
import { componentLibraryDocs } from './docs-en/advanced/migration-and-troubleshooting.js'
import { oxlintDocs } from './docs-en/advanced/oxlint.js'
import { runtimeDocs } from './docs-en/advanced/runtime.js'
import { formattingDocs, typescriptDocs } from './docs-en/advanced/tooling.js'
import { troubleshootingDoc } from './docs-en/advanced/troubleshooting.js'
import { aiDocs } from './docs-en/guide/ai.js'
import { buildAndPerfDocs } from './docs-en/guide/build-and-perf.js'
import { gettingStartedDocs } from './docs-en/guide/getting-started.js'
import { reactivityDocs } from './docs-en/guide/reactivity.js'
import { sfcSyntaxDocs } from './docs-en/guide/sfc-syntax.js'
import { stylesAndRoutingDocs } from './docs-en/guide/styles-and-routing.js'
import { browserRecipeDocs } from './docs-en/recipes/browser.js'
import { contentRecipeDocs } from './docs-en/recipes/content.js'
import { deployRecipeDocs } from './docs-en/recipes/deploy.js'
import { interactionRecipeDocs } from './docs-en/recipes/interaction.js'
import { blogRecipeDocs, navRecipeDocs } from './docs-en/recipes/nav-and-blog.js'
import { staticSearchDocs } from './docs-en/recipes/static-search.js'
import { enDocMeta } from './docs-en-meta.js'

export { enDocMeta, type EnDocMetaEntry } from './docs-en-meta.js'

const ALL_EN_DOCS: DocEntry[] = [
  ...gettingStartedDocs,
  ...aiDocs,
  ...sfcSyntaxDocs,
  ...reactivityDocs,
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

const TRANSLATED_ARTICLES: Record<string, DocEntry> = Object.fromEntries(
  ALL_EN_DOCS.map((entry) => [entry.slug, entry]),
)

export const TRANSLATED_DOC_SLUGS = new Set(Object.keys(TRANSLATED_ARTICLES))

export const enDocArticles: DocEntry[] = docArticles.map((zh) => {
  const full = TRANSLATED_ARTICLES[zh.slug]
  if (full) return full
  const meta = enDocMeta[zh.slug]
  return {
    slug: zh.slug,
    group: meta?.group ?? zh.group,
    title: meta?.title ?? zh.title,
    navTitle: meta?.navTitle ?? zh.navTitle,
    summary: meta?.summary ?? zh.summary,
    sections: zh.sections,
  }
})

export const enDocsNavGroups = buildNavGroups(enDocArticles)
