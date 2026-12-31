import type { HooksPageEntry } from '../types.js'
import { zhAsyncStoreHooks } from './async-store.js'
import { zhDomEventsHooks } from './dom-events.js'
import { zhDomObserversHooks } from './dom-observers.js'
import { zhStateTimingHooks } from './state-timing.js'

const bySlug = new Map<string, HooksPageEntry>(
  [...zhStateTimingHooks, ...zhAsyncStoreHooks, ...zhDomEventsHooks, ...zhDomObserversHooks].map(
    (item) => [item.slug, item],
  ),
)

export const zhHookEntries: HooksPageEntry[] = [
  bySlug.get('use-local-storage')!,
  bySlug.get('use-session-storage')!,
  bySlug.get('use-debounce')!,
  bySlug.get('use-throttle')!,
  bySlug.get('use-async-action')!,
  bySlug.get('define-store')!,
  bySlug.get('use-element-effect')!,
  bySlug.get('use-event-listener')!,
  bySlug.get('use-resize-observer')!,
  bySlug.get('use-intersection-observer')!,
  bySlug.get('use-click-outside')!,
  bySlug.get('use-media-query')!,
]
