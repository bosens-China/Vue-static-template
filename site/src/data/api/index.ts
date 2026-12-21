import { buildNavGroups, type DocEntry } from '../doc-types.js'
import { coreApiDoc } from './core.js'
import { macrosApiDoc } from './macros.js'
import { nodeApiDoc } from './node.js'
import { vitePluginApiDoc } from './vite-plugin.js'

export const apiEntries: DocEntry[] = [macrosApiDoc, vitePluginApiDoc, nodeApiDoc, coreApiDoc]

export const apiNavGroups = buildNavGroups(apiEntries)
