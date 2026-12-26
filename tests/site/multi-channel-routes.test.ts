import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiEntries, apiNavGroups } from '../../site/src/data/api/index.js'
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

  it('keeps all legacy /api/* routes unbroken including /api/use while deduplicating API nav', () => {
    const slugs = apiEntries.map((entry) => entry.slug)
    expect(slugs).toEqual([
      'overview',
      'macros',
      'vite-plugin',
      'markdown',
      'diagnostics',
      'use',
      'node',
      'core',
    ])
    const navSlugs = apiNavGroups.flatMap((group) => group.items.map((item) => item.slug))
    expect(navSlugs).not.toContain('use')
    expect(navSlugs).toContain('overview')
    expect(navSlugs).toContain('node')
    expect(navSlugs).toContain('core')
  })

  it('wires 5-channel top header, 4-pillar homepage, and shared SectionLayout across channels', () => {
    const rootLayout = fs.readFileSync(path.join(SITE_ROOT, 'pages/layout.vue'), 'utf8')
    for (const label of ['框架', '组件', 'Hooks', '底层 & API', '游乐场']) {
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
