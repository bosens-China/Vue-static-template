import type { ChildInitCall } from '../../../compiler/variants/binding-types.js'
import type { DynamicForBlock, DynamicIfBlock } from '../../../compiler/context.js'
import {
  getDynamicMountSpec,
  type DynamicMountSpec,
} from '../../../compiler/dynamic-mount/types.js'
import { NODE_TYPES, type TemplateChildNode } from '../../../sfc/parse.js'
import type { IdentifierAllocator } from '../hygiene/index.js'
import { collectChildInitImports } from '../props/hydrate.js'

export function collectAllChildComponentImports(params: {
  childInits: readonly ChildInitCall[]
  dynamicIfBlocks: readonly DynamicIfBlock[]
  dynamicForBlocks: readonly DynamicForBlock[]
  compImportPrefix: string
  topImports: string[]
  hygieneAllUsed: ReadonlySet<string>
  allocator: IdentifierAllocator
}): { importedChildAlias: Map<string, string>; importedMountAlias: Map<string, string> } {
  const { childInits, dynamicIfBlocks, dynamicForBlocks, compImportPrefix, topImports } = params
  const { hygieneAllUsed, allocator } = params
  const importedChildAlias = collectChildInitImports(
    childInits,
    compImportPrefix,
    topImports,
    hygieneAllUsed,
  )
  for (const alias of importedChildAlias.values()) allocator.reserve(alias)
  const importedMountAlias = collectDynamicMountAliases(
    dynamicIfBlocks,
    dynamicForBlocks,
    compImportPrefix,
    topImports,
    new Set([...hygieneAllUsed, ...importedChildAlias.values()]),
  )
  for (const alias of importedMountAlias.values()) allocator.reserve(alias)
  return { importedChildAlias, importedMountAlias }
}

function walkCollectSpecs(nodes: readonly TemplateChildNode[], out: DynamicMountSpec[]): void {
  for (const node of nodes) {
    if (node.type !== NODE_TYPES.ELEMENT) continue
    const spec = getDynamicMountSpec(node)
    if (spec) out.push(spec)
    if (node.children.length > 0) walkCollectSpecs(node.children, out)
  }
}

export function collectDynamicMountAliases(
  dynamicIfBlocks: readonly DynamicIfBlock[],
  dynamicForBlocks: readonly DynamicForBlock[],
  compImportPrefix: string,
  topImports: string[],
  reservedNames?: ReadonlySet<string>,
): Map<string, string> {
  const specs = collectDynamicMountSpecs(dynamicIfBlocks, dynamicForBlocks)
  return collectDynamicMountImports(specs, compImportPrefix, topImports, reservedNames)
}

export function collectDynamicMountSpecs(
  dynamicIfBlocks: readonly DynamicIfBlock[],
  dynamicForBlocks: readonly DynamicForBlock[],
): DynamicMountSpec[] {
  const out: DynamicMountSpec[] = []
  for (const block of dynamicIfBlocks) {
    for (const branch of block.branches) walkCollectSpecs(branch.nodes, out)
  }
  for (const block of dynamicForBlocks) {
    walkCollectSpecs([block.templateNode], out)
  }
  return out
}

export function collectDynamicMountImports(
  specs: readonly DynamicMountSpec[],
  compImportPrefix: string,
  topImports: string[],
  reservedNames?: ReadonlySet<string>,
): Map<string, string> {
  const importedMountAlias = new Map<string, string>()
  const usedNames = new Set<string>(reservedNames)

  for (const spec of specs) {
    if (importedMountAlias.has(spec.componentKebab)) continue
    const exportFn = spec.mountExportName
    let localFn = exportFn
    let suffix = 2
    while (usedNames.has(localFn)) localFn = `${exportFn}${suffix++}`
    usedNames.add(localFn)
    importedMountAlias.set(spec.componentKebab, localFn)

    const importSpec = localFn === exportFn ? exportFn : `${exportFn} as ${localFn}`
    const fromLiteral = `'${compImportPrefix}${spec.componentKebab}.js'`
    const existingIdx = topImports.findIndex(
      (line) => line.startsWith('import { ') && line.endsWith(` } from ${fromLiteral}`),
    )
    if (existingIdx !== -1) {
      const existing = topImports[existingIdx]!
      const closeBrace = existing.lastIndexOf(' } from ')
      topImports[existingIdx] =
        `${existing.slice(0, closeBrace)}, ${importSpec}${existing.slice(closeBrace)}`
    } else {
      topImports.push(`import { ${importSpec} } from ${fromLiteral}`)
    }
  }

  return importedMountAlias
}
