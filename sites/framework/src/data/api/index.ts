import { stripInlineMarkdown } from '../../utils/markdown-inline.js'
import { coreApiPage } from './packages/core.js'
import { markdownApiPage } from './packages/markdown.js'
import { nodeApiPage } from './packages/node.js'
import { reactivityCoreApiPage } from './reactivity/core.js'
import { reactivityUtilitiesApiPage } from './reactivity/utilities.js'
import { sfcMacrosApiPage } from './sfc/component-macros.js'
import { domAndAsyncApiPage } from './sfc/dom-and-async.js'
import { pageMacrosApiPage } from './sfc/page-macros.js'
import {
  buildApiNavGroups,
  type ApiIndexCategory,
  type ApiIndexGroup,
  type ApiPageDoc,
} from './types.js'
import { diagnosticsAndCliApiPage } from './vite-plugin/diagnostics-cli.js'
import { vitePluginOptionsApiPage } from './vite-plugin/options.js'
import { routingAndEndpointsApiPage } from './vite-plugin/routing.js'

export const apiPages: ApiPageDoc[] = [
  sfcMacrosApiPage,
  pageMacrosApiPage,
  domAndAsyncApiPage,
  reactivityCoreApiPage,
  reactivityUtilitiesApiPage,
  vitePluginOptionsApiPage,
  routingAndEndpointsApiPage,
  diagnosticsAndCliApiPage,
  markdownApiPage,
  nodeApiPage,
  coreApiPage,
]

export const apiNavGroups = buildApiNavGroups(apiPages)

function compactSymbolLabel(name: string): string {
  return name.replace(/\([^)]*\)/, '()')
}

function buildApiIndexGroups(): ApiIndexGroup[] {
  const groups: ApiIndexGroup[] = []
  const byGroup = new Map<string, ApiIndexGroup>()

  for (const page of apiPages) {
    let group = byGroup.get(page.group)
    if (!group) {
      group = { group: page.group, categories: [] }
      byGroup.set(page.group, group)
      groups.push(group)
    }

    const category: ApiIndexCategory = {
      title: page.title,
      description: page.summary,
      items: page.items.map((item) => {
        const summary = stripInlineMarkdown(item.summary)
        return {
          name: compactSymbolLabel(item.name),
          ...(item.badge ? { badge: item.badge } : {}),
          summary,
          path: `framework/api/${page.slug}.html#${item.id}`,
          keywords:
            `${item.name} ${page.title} ${page.group} ${item.badge ?? ''} ${summary} ${item.keywords ?? ''}`.toLowerCase(),
        }
      }),
    }
    group.categories.push(category)
  }

  return groups
}

export const apiIndexGroups: ApiIndexGroup[] = buildApiIndexGroups()
