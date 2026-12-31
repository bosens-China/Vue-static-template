import { buildNavGroups, type DocEntry } from '../../../data/doc-types.js'
import { enHooksDomDoc } from './dom.js'
import { enHooksOverviewDoc } from './overview.js'
import { enHooksStateAndAsyncDoc } from './state-and-async.js'
import { enHooksStoreDoc } from './store.js'

export const enHooksEntries: DocEntry[] = [
  enHooksOverviewDoc,
  enHooksStateAndAsyncDoc,
  enHooksStoreDoc,
  enHooksDomDoc,
]

export const enHooksNavGroups = buildNavGroups(enHooksEntries)
