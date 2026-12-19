import { buildNavGroups, type DocEntry } from '../doc-types'
import { coreApiDoc } from './core'
import { macrosApiDoc } from './macros'
import { nodeApiDoc } from './node'
import { vitePluginApiDoc } from './vite-plugin'

export const apiEntries: DocEntry[] = [macrosApiDoc, vitePluginApiDoc, nodeApiDoc, coreApiDoc]

export const apiNavGroups = buildNavGroups(apiEntries)
