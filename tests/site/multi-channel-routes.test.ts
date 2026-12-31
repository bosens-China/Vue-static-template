import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiIndexGroups, apiNavGroups, apiPages } from '../../site/src/data/api/index.js'
import { hooksEntries, hooksNavGroups } from '../../site/src/data/use/index.js'
import { getHomeContent, getSiteUi } from '../../site/src/i18n/index.js'

const SITE_ROOT = path.resolve(import.meta.dirname, '../../site/src')

describe('multi-channel site data & layout shell', () => {
  it('splits @vue-static-template/use into 4 focused Hooks pages', () => {
    expect(hooksEntries.map((entry) => entry.slug)).toEqual([
      'overview',
      'state-and-async',
      'store',
      'dom',
    ])
    const navSlugs = hooksNavGroups.flatMap((group) => group.items.map((item) => item.slug))
    expect(navSlugs).toEqual(['overview', 'state-and-async', 'store', 'dom'])
  })

  it('organizes Vue 3 style functional API pages and filterable API index groups', () => {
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
      true,
    )
    expect(fs.existsSync(path.join(SITE_ROOT, 'pages/(framework)/api/index.vue'))).toBe(true)
  })

  it('unifies Portal and all sub-sites onto zero-LuLu EditorialLayout with strict header isolation', () => {
    const editorialLayout = fs.readFileSync(
      path.join(SITE_ROOT, 'components/editorial/EditorialLayout.vue'),
      'utf8',
    )
    expect(editorialLayout).toContain('getSiteUi(page.locale)')
    expect(editorialLayout).toContain('page.alternates')
    expect(editorialLayout).toContain('data-site-brand')
    expect(editorialLayout).not.toContain('@vue-static-template/lulu')

    const frameworkWrapper = fs.readFileSync(
      path.join(SITE_ROOT, 'pages/(framework)/layout.vue'),
      'utf8',
    )
    expect(frameworkWrapper).toContain('<slot />')

    const zhNav = getSiteUi('zh').nav
    const enNav = getSiteUi('en').nav
    expect([zhNav.docs, zhNav.api, zhNav.playground]).toEqual(['指南', 'API', '游乐场'])
    expect([enNav.docs, enNav.api, enNav.playground]).toEqual(['Guide', 'API', 'Playground'])

    const portalPage = fs.readFileSync(path.join(SITE_ROOT, 'pages/(portal)/index.vue'), 'utf8')
    for (const needle of ['getHomeContent(page.locale)', '/lulu/', '/hooks/[slug]', "'overview'"]) {
      expect(portalPage).toContain(needle)
    }
    const zhHomePkgs = getHomeContent('zh').packages.map((item) => item.pkg)
    const enHomePkgs = getHomeContent('en').packages.map((item) => item.pkg)
    for (const pkg of [
      '@vue-static-template/node',
      '@vue-static-template/core',
      '@vue-static-template/markdown',
    ]) {
      expect(zhHomePkgs).toContain(pkg)
      expect(enHomePkgs).toContain(pkg)
    }

    for (const rel of [
      'pages/(portal)/layout.vue',
      'pages/(portal)/index.vue',
      'pages/(portal)/404.vue',
      'pages/(framework)/docs/layout.vue',
      'pages/(framework)/docs/[slug].vue',
      'pages/(framework)/api/layout.vue',
      'pages/(framework)/api/index.vue',
      'pages/(framework)/api/[slug].vue',
      'pages/(framework)/playground/index.vue',
      'pages/hooks/layout.vue',
      'pages/hooks/[slug].vue',
      'pages/lulu/index.vue',
    ]) {
      const content = fs.readFileSync(path.join(SITE_ROOT, rel), 'utf8')
      expect(content, `Unexpected LuLu import in ${rel}`).not.toMatch(
        /\bimport\b[^'"]*['"]@vue-static-template\/lulu/,
      )
    }

    for (const rel of [
      'pages/(framework)/docs/layout.vue',
      'pages/(framework)/api/layout.vue',
      'pages/(framework)/playground/index.vue',
      'pages/lulu/layout.vue',
      'pages/hooks/layout.vue',
    ]) {
      const content = fs.readFileSync(path.join(SITE_ROOT, rel), 'utf8')
      expect(content).toContain(
        "import EditorialLayout from '@/components/editorial/EditorialLayout.vue'",
      )
    }
  })
})
