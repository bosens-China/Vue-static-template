import type { ImplicitInitParam } from '../../../compiler/routing/i18n-lift.js'
import type { ChildEventCallback, ChildInitCall } from '../../../compiler/variants/binding-types.js'
import type { IdentifierAllocator } from '../hygiene/index.js'
import { formatPropKeyExpr } from './index.js'

export const BATCH_INIT_THRESHOLD = 4

export function formatChildEventCallbackEntries(
  eventCallbacks: readonly ChildEventCallback[],
  useSignalRuntime: boolean,
  refUpdateFnMap?: ReadonlyMap<string, string>,
): string[] {
  const handlersByCallback = new Map<string, string[]>()
  for (const cb of eventCallbacks) {
    let expr = cb.handlerExpr
    if (cb.modelTargetVar && !useSignalRuntime) {
      const updateFn = refUpdateFnMap?.get(cb.modelTargetVar)
      if (updateFn && expr.endsWith(' }')) {
        expr = `${expr.slice(0, -2)}; ${updateFn}() }`
      }
    }
    const list = handlersByCallback.get(cb.callbackName) ?? []
    list.push(expr)
    handlersByCallback.set(cb.callbackName, list)
  }
  const entries: string[] = []
  for (const [cbName, handlers] of handlersByCallback) {
    const merged =
      handlers.length === 1
        ? handlers[0]!
        : `(...__args) => { ${handlers.map((h) => `(${h})(...__args)`).join('; ')} }`
    entries.push(`${cbName}: ${merged}`)
  }
  return entries
}

export interface BatchChildInitOptions {
  childInits: readonly ChildInitCall[]
  importedChildAlias: ReadonlyMap<string, string>
  queryRoot: string
  usesSafeMount: boolean
  safeMountFnName: string
  childHandleMap: ReadonlyMap<number, string>
  allocator?: IdentifierAllocator
}

export interface BatchChildInitPlan {
  batchBlockByFirstIndex: Map<number, string[]>
  batchedIndices: Set<number>
}

export function formatRuntimePropEntries(
  runtimeProps: readonly { key: string; expr: string }[],
): string[] {
  const entries: string[] = []
  for (const rp of runtimeProps) {
    const k = formatPropKeyExpr(rp.key)
    entries.push(k === rp.expr ? k : `${k}: ${rp.expr}`)
  }
  return entries
}

export function appendImplicitParamEntries(
  out: string[],
  seen: Set<string>,
  implicitParams?: readonly ImplicitInitParam[],
): void {
  for (const imp of implicitParams ?? []) {
    if (seen.has(imp.wireKey)) continue
    seen.add(imp.wireKey)
    const def = imp.defaultExpr ? ` = ${imp.defaultExpr}` : ''
    out.push(
      imp.wireKey === imp.localName
        ? `${imp.localName}${def}`
        : `${formatPropKeyExpr(imp.wireKey)}: ${imp.localName}${def}`,
    )
  }
}

function escapeTemplateChunk(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
}

function detectSequentialRange(
  ids: readonly string[],
): { prefix: string; start: number; end: number } | null {
  if (ids.length === 0) return null
  const first = ids[0]!
  const match = /^(.*?)(\d+)$/.exec(first)
  if (!match) return null
  const prefix = match[1]!
  const numStr = match[2]!
  const start = Number(numStr)
  if (numStr !== String(start) || !Number.isSafeInteger(start)) return null
  const end = start + ids.length - 1
  if (!Number.isSafeInteger(end)) return null
  for (let i = 1; i < ids.length; i++) {
    if (ids[i] !== `${prefix}${start + i}`) return null
  }
  return { prefix, start, end }
}

export function planBatchedChildInits(opts: BatchChildInitOptions): BatchChildInitPlan {
  const {
    childInits,
    importedChildAlias,
    queryRoot,
    usesSafeMount,
    safeMountFnName,
    childHandleMap,
    allocator,
  } = opts
  const batchBlockByFirstIndex = new Map<number, string[]>()
  const batchedIndices = new Set<number>()
  if (childInits.length < BATCH_INIT_THRESHOLD) {
    return { batchBlockByFirstIndex, batchedIndices }
  }

  interface GroupEntry {
    index: number
    child: ChildInitCall
  }
  interface GroupMeta {
    initFn: string
    componentPascal: string
    hasProps: boolean
    entries: GroupEntry[]
  }

  const groups = new Map<string, GroupMeta>()
  childInits.forEach((child, index) => {
    if (child.hydrateStrategy) return
    if (childHandleMap.has(index)) return
    if (child.eventCallbacks.length > 0) return
    if (child.runtimeProps.some((rp) => rp.isDynamic)) return
    const initFn = importedChildAlias.get(child.componentKebab) ?? `init${child.componentPascal}`
    const hasProps = child.runtimeProps.length > 0
    const key = `${child.componentKebab}\0${initFn}\0${child.componentPascal}\0${hasProps ? '1' : '0'}`
    let group = groups.get(key)
    if (!group) {
      group = { initFn, componentPascal: child.componentPascal, hasProps, entries: [] }
      groups.set(key, group)
    }
    group.entries.push({ index, child })
  })

  let fallbackTableSeq = 0
  const allocTableVar = (): string => {
    if (allocator) return allocator.allocate('__items')
    fallbackTableSeq++
    return fallbackTableSeq === 1 ? '__items' : `__items${fallbackTableSeq}`
  }

  for (const group of groups.values()) {
    if (group.entries.length < BATCH_INIT_THRESHOLD) continue
    const firstIndex = group.entries[0]!.index
    for (const entry of group.entries) batchedIndices.add(entry.index)

    const escapedPascal = group.componentPascal.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const wrapCall = (rawCall: string): string =>
      usesSafeMount ? `${safeMountFnName}('${escapedPascal}', () => ${rawCall})` : rawCall

    const loopAlloc = allocator ? allocator.fork() : null
    if (!group.hasProps) {
      const ids = group.entries.map((e) => e.child.instanceId)
      const seq = detectSequentialRange(ids)
      if (seq) {
        const idxVar = loopAlloc ? loopAlloc.allocate('__i') : '__i'
        const sel = `\`[data-c="${escapeTemplateChunk(seq.prefix)}\${${idxVar}}"]\``
        const call = wrapCall(`${group.initFn}(${queryRoot}.querySelector(${sel}))`)
        batchBlockByFirstIndex.set(firstIndex, [
          `for (let ${idxVar} = ${seq.start}; ${idxVar} <= ${seq.end}; ${idxVar}++) {\n  ${call}\n}`,
        ])
      } else {
        const idVar = loopAlloc ? loopAlloc.allocate('__id') : '__id'
        const sel = `\`[data-c="\${${idVar}}"]\``
        const call = wrapCall(`${group.initFn}(${queryRoot}.querySelector(${sel}))`)
        const idList = ids.map((id) => JSON.stringify(id)).join(', ')
        batchBlockByFirstIndex.set(firstIndex, [
          `for (const ${idVar} of [${idList}]) {\n  ${call}\n}`,
        ])
      }
      continue
    }

    const itemsVar = allocTableVar()
    const idVar = loopAlloc ? loopAlloc.allocate('__id') : '__id'
    const propVar = loopAlloc ? loopAlloc.allocate('__p') : '__p'
    const rows = group.entries.map(({ child }) => {
      const propsBody = formatRuntimePropEntries(child.runtimeProps).join(', ')
      return `  [${JSON.stringify(child.instanceId)}, { ${propsBody} }],`
    })
    const sel = `\`[data-c="\${${idVar}}"]\``
    const call = wrapCall(`${group.initFn}(${queryRoot}.querySelector(${sel}), ${propVar})`)
    batchBlockByFirstIndex.set(firstIndex, [
      `const ${itemsVar} = [\n${rows.join('\n')}\n]`,
      `for (const [${idVar}, ${propVar}] of ${itemsVar}) {\n  ${call}\n}`,
    ])
  }

  return { batchBlockByFirstIndex, batchedIndices }
}
