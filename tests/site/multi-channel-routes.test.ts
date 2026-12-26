import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiIndexGroups, apiNavGroups, apiPages } from '../../site/src/data/api/index.js'
import { hooksEntries, hooksNavGroups } from '../../site/src/data/use/index.js'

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
    expect(fs.existsSync(path.join(SITE_ROOT, 'pages/api/index.vue'))).toBe(true)
  })

  it('wires 5-channel top header, 4-pillar homepage, and shared SectionLayout across channels', () => {
    const rootLayout = fs.readFileSync(path.join(SITE_ROOT, 'pages/layout.vue'), 'utf8')
    for (const label of ['指南', 'API', '组件', 'Hooks', '游乐场']) {
      expect(rootLayout).toContain(label)
    }

    const homePage = fs.readFileSync(path.join(SITE_ROOT, 'pages/index.vue'), 'utf8')
    for (const needle of [
      'vite-plugin-vue-static',
      '@vue-static-template/lulu',
      '@vue-static-template/use',
      '/components/',
      "'overview'",
    ]) {
      expect(homePage).toContain(needle)
    }

    for (const rel of ['pages/docs/layout.vue', 'pages/api/layout.vue', 'pages/use/layout.vue']) {
      const content = fs.readFileSync(path.join(SITE_ROOT, rel), 'utf8')
      expect(content).toContain("import SectionLayout from '@/components/SectionLayout.vue'")
    }
  })
})
