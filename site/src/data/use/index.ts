import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { useDomDoc } from './dom.js'
import { useOverviewDoc } from './overview.js'
import { useStateAndAsyncDoc } from './state-and-async.js'
import { useStoreDoc } from './store.js'

export const hooksEntries: DocEntry[] = [
  useOverviewDoc,
  useStateAndAsyncDoc,
  useStoreDoc,
  useDomDoc,
]

export const hooksNavGroups = buildNavGroups(hooksEntries)
