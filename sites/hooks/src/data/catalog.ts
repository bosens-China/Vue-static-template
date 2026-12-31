import { enGuideEntries } from './guides/en.js'
import { zhGuideEntries } from './guides/zh.js'
import { enHookEntries } from './hooks-en/index.js'
import { zhHookEntries } from './hooks-zh/index.js'
import type { HooksCategoryId, HooksPageEntry, Locale } from './types.js'

export interface SidebarGroup {
  id: HooksCategoryId
  label: string
  items: Array<{ slug: string; navLabel: string; shortDesc: string }>
}

export const CATEGORY_LABELS: Record<Locale, Record<HooksCategoryId, string>> = {
  zh: {
    guides: '指南',
    state: '状态与存储',
    timing: '时序与异步',
    store: '共享 Store',
    dom: 'DOM 与观察器',
  },
  en: {
    guides: 'Guide',
    state: 'State & Storage',
    timing: 'Timing & Async',
    store: 'Store',
    dom: 'DOM & Observers',
  },
}

const ORDERED_CATEGORIES: HooksCategoryId[] = ['guides', 'state', 'timing', 'store', 'dom']

export function getAllEntries(locale: Locale): HooksPageEntry[] {
  const guides = locale === 'en' ? enGuideEntries : zhGuideEntries
  const hooks = locale === 'en' ? enHookEntries : zhHookEntries
  return [...guides, ...hooks]
}

export function getHookEntries(locale: Locale): HooksPageEntry[] {
  return locale === 'en' ? enHookEntries : zhHookEntries
}

export function getSidebarGroups(locale: Locale): SidebarGroup[] {
  const entries = getAllEntries(locale)
  const labels = CATEGORY_LABELS[locale]
  return ORDERED_CATEGORIES.map((id) => ({
    id,
    label: labels[id],
    items: entries
      .filter((entry) => entry.category === id)
      .map((entry) => ({
        slug: entry.slug,
        navLabel: entry.navLabel,
        shortDesc: entry.shortDesc,
      })),
  }))
}

export function getHookCategories(locale: Locale): SidebarGroup[] {
  return getSidebarGroups(locale).filter((group) => group.id !== 'guides')
}
