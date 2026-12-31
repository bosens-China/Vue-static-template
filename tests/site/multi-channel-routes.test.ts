import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiIndexGroups, apiNavGroups, apiPages } from '../../sites/framework/src/data/api/index.js'
import { docArticles, docsNavGroups } from '../../sites/framework/src/data/docs/index.js'
import { createPortalLinks } from '../../sites/home/src/data/links.js'
import { getAllEntries, getHookEntries } from '../../sites/hooks/src/data/catalog.js'
import { loadAllComponentMetas } from '../../sites/lulu/src/data/components.js'
import { loadAllLuluGuideMetas } from '../../sites/lulu/src/data/guides.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')

describe('4-site data & route architecture contracts', () => {
  it('organizes sites/framework into Vue 3 style functional API pages decoupled from @vue-static-template/use', () => {
    expect(apiPages.map((page) => page.slug)).toEqual([
      'sfc-macros',
      'page-macros',
      'dom-and-async',
      'reactivity-core',
      'reactivity-utilities',
      'vite-plugin',
      'routing-and-endpoints',
      'diagnostics-and-cli',
      'markdown',
      'node',
      'core',
    ])
    const navSlugs = apiNavGroups.flatMap((group) => group.items.map((item) => item.slug))
    expect(navSlugs).toEqual(apiPages.map((page) => page.slug))
    expect(apiIndexGroups.some((group) => group.group.includes('@vue-static-template/use'))).toBe(
      false,
    )
    expect(
      apiIndexGroups.every((group) =>
        group.categories.every((cat) =>
          cat.items.every((item) => item.path.startsWith('framework/api/')),
        ),
      ),
    ).toBe(true)

    expect(docArticles.length).toBeGreaterThanOrEqual(20)
    expect(docsNavGroups.flatMap((group) => group.items).length).toBe(docArticles.length)
    expect(
      fs.existsSync(path.join(REPO_ROOT, 'sites/framework/src/pages/framework/api/index.vue')),
    ).toBe(true)
    expect(
      fs.existsSync(
        path.join(REPO_ROOT, 'sites/framework/src/pages/framework/playground/index.vue'),
      ),
    ).toBe(true)
  })

  it('organizes sites/hooks with 4 guides and all 12 per-hook reference entries in zh & en', () => {
    const zhEntries = getAllEntries('zh')
    const enEntries = getAllEntries('en')
    expect(zhEntries.map((entry) => entry.slug)).toEqual(enEntries.map((entry) => entry.slug))

    for (const guideSlug of ['overview', 'state-and-async', 'store', 'dom']) {
      expect(zhEntries.some((entry) => entry.slug === guideSlug)).toBe(true)
    }

    const expectedHooks = [
      'use-local-storage',
      'use-session-storage',
      'use-debounce',
      'use-throttle',
      'use-async-action',
      'define-store',
      'use-element-effect',
      'use-event-listener',
      'use-resize-observer',
      'use-intersection-observer',
      'use-click-outside',
      'use-media-query',
    ]
    expect(getHookEntries('zh').map((entry) => entry.slug)).toEqual(expectedHooks)
    expect(getHookEntries('en').map((entry) => entry.slug)).toEqual(expectedHooks)
  })

  it('builds locale-aware cross-site links in sites/home and authentic guides/components in sites/lulu', () => {
    const zhLinks = createPortalLinks('/Vue-static-template/', 'zh')
    expect(zhLinks.framework).toBe('/Vue-static-template/framework/')
    expect(zhLinks.frameworkGuide).toBe('/Vue-static-template/framework/docs/introduction.html')
    expect(zhLinks.frameworkApi).toBe('/Vue-static-template/framework/api/')
    expect(zhLinks.frameworkPlayground).toBe('/Vue-static-template/framework/playground/')
    expect(zhLinks.lulu).toBe('/Vue-static-template/lulu/')
    expect(zhLinks.hooks).toBe('/Vue-static-template/hooks/')
    expect(zhLinks.llms).toBe('/Vue-static-template/llms.txt')

    const enLinks = createPortalLinks('/Vue-static-template/', 'en')
    expect(enLinks.home).toBe('/Vue-static-template/en/')
    expect(enLinks.framework).toBe('/Vue-static-template/en/framework/')
    expect(enLinks.lulu).toBe('/Vue-static-template/en/lulu/')
    expect(enLinks.hooks).toBe('/Vue-static-template/en/hooks/')
    expect(enLinks.llms).toBe('/Vue-static-template/llms.txt')

    const guides = loadAllLuluGuideMetas()
    const components = loadAllComponentMetas()
    expect(guides.map((g) => g.slug)).toEqual([
      'getting-started',
      'theming',
      'icons',
      'composables',
    ])
    expect(components.length).toBeGreaterThanOrEqual(50)
    expect(components.some((c) => c.slug === 'lu-button')).toBe(true)
  })
})
