import type { HooksPageEntry } from '../types.js'
import { enAsyncStoreHooks } from './async-store.js'
import { enDomEventsHooks } from './dom-events.js'
import { enDomObserversHooks } from './dom-observers.js'
import { enStateTimingHooks } from './state-timing.js'

const bySlug = new Map<string, HooksPageEntry>(
  [...enStateTimingHooks, ...enAsyncStoreHooks, ...enDomEventsHooks, ...enDomObserversHooks].map(
    (item) => [item.slug, item],
  ),
)

export const enHookEntries: HooksPageEntry[] = [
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
