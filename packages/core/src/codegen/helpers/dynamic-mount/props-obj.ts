import type { DynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import {
  buildModelAssignStmt,
  buildModelValueRhs,
  resolveModelTarget,
} from '../../../compiler/fallthrough/model.js'
import {
  extractFreeIdentifiers,
  normalizeEventHandlerExpr,
  parseJsExpression,
} from '../../../utils/ast.js'
import { rewriteExpressionForRuntime } from '../../../utils/expr.js'
import type { DynamicRenderCodegenContext } from '../../dynamic-render.js'
import type { IdentifierAllocator } from '../hygiene/index.js'
import { formatPropKeyExpr } from '../props/index.js'
import { collectAssignedRefsInExpr } from '../shared-transform.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

function isHandlerReference(raw: string): boolean {
  try {
    const { expr } = parseJsExpression(raw)
    return expr.type === 'Identifier' || expr.type === 'MemberExpression'
  } catch {
    return false
  }
}

export interface DynamicMountPropBinding {
  key: string
  expr: string
  deps: Set<string>
}

export function formatDynamicMountPropsObj(params: {
  spec: DynamicMountSpec
  locals: ReadonlySet<string>
  ctx: DynamicRenderCodegenContext
  staticSubs: ReadonlyMap<string, unknown>
  allocator: IdentifierAllocator
  rwExpr: (rawExpr: string, locals: ReadonlySet<string>, isEvent?: boolean | 'callback') => string
  collectDeps?: (rawExpr: string, locals: ReadonlySet<string>) => Set<string>
}): {
  propsArgExpr: string
  reactiveUpdates: DynamicMountPropBinding[]
} {
  const { spec, locals, ctx, staticSubs, allocator, rwExpr, collectDeps } = params
  const useSignal = ctx.analyzed.useSignalRuntime
  const refUpdateFnMap = ctx.refUpdateFnMap
  const entries: string[] = []
  const reactiveUpdates: DynamicMountPropBinding[] = []

  for (const rp of spec.runtimeProps) {
    const k = formatPropKeyExpr(rp.key)
    if (rp.isDynamic) {
      const expr = rwExpr(rp.rawExpr, locals)
      entries.push(k === expr ? k : `${k}: ${expr}`)
      if (rp.isChildReactive) {
        reactiveUpdates.push({
          key: rp.key,
          expr,
          deps: collectDeps ? collectDeps(rp.rawExpr, locals) : new Set(),
        })
      }
    } else {
      const expr =
        rp.staticValue !== undefined
          ? (JSON.stringify(rp.staticValue) ?? 'undefined')
          : rwExpr(rp.rawExpr, locals)
      entries.push(k === expr ? k : `${k}: ${expr}`)
    }
  }

  if (spec.needsRootPrefix) {
    const rpExpr = ctx.rootPrefixExpr ?? "'./'"
    entries.push(rpExpr === 'rootPrefix' ? 'rootPrefix' : `rootPrefix: ${rpExpr}`)
  }
  if (spec.needsLocale && ctx.localeExpr) {
    entries.push(
      ctx.localeExpr === '__vstLocale' ? '__vstLocale' : `__vstLocale: ${ctx.localeExpr}`,
    )
  }
  for (const lifted of ctx.dynamicMountLiftedMap?.get(spec) ?? []) {
    const k = formatPropKeyExpr(lifted.key)
    entries.push(k === lifted.expr ? k : `${k}: ${lifted.expr}`)
  }

  const handlersByCb = new Map<string, string[]>()
  for (const cb of spec.eventCallbacks) {
    let handlerExpr: string
    if (cb.isModel) {
      const { assignLhs, modelTargetVar, safeRefMember } = resolveModelTarget({
        rawExpr: cb.rawHandlerExpr,
        analyzed: ctx.analyzed,
        staticSubs,
        file: ctx.filePath ?? '<template>',
        loc: cb.loc,
        kind: 'component',
        localVars: locals,
        enclosingForRootRefs: ctx.enclosingForRootRefs,
      })
      const rhs = buildModelValueRhs(cb.modelModifiers ?? [])
      const assignStmt = buildModelAssignStmt(
        assignLhs,
        rhs,
        safeRefMember,
        ctx.analyzed.hygiene?.reactivityAliases.isRef,
      )
      const updateCalls: string[] = []
      if (!useSignal && refUpdateFnMap) {
        const pushUpdate = (refName: string): void => {
          ctx.mutatedRefs?.add(refName)
          const fn = refUpdateFnMap.get(refName)
          if (fn && !updateCalls.includes(`${fn}()`)) updateCalls.push(`${fn}()`)
        }
        if (modelTargetVar && refUpdateFnMap.has(modelTargetVar)) pushUpdate(modelTargetVar)
        else if (ctx.enclosingForRootRefs?.length) {
          for (const rootRef of ctx.enclosingForRootRefs) {
            if (refUpdateFnMap.has(rootRef)) pushUpdate(rootRef)
          }
        }
      }
      const suffix = updateCalls.length > 0 ? `; ${updateCalls.join('; ')}` : ''
      handlerExpr = `(__v) => { ${assignStmt}${suffix} }`
    } else {
      const clean = normalizeEventHandlerExpr(cb.rawHandlerExpr)
      const refsLocal =
        locals.size > 0 && [...extractFreeIdentifiers(clean)].some((id) => locals.has(id))
      if (isHandlerReference(clean) && !refsLocal) {
        handlerExpr = rwExpr(clean, locals, 'callback')
      } else if (isHandlerReference(clean)) {
        const argsVar = allocator.allocate('__args', 'underscore')
        const callee = rwExpr(clean, locals, 'callback')
        handlerExpr = `(...${argsVar}) => (${callee})(...${argsVar})`
      } else {
        const argsVar = allocator.allocate('__args', 'underscore')
        const withArgs = clean.includes('$event')
          ? rewriteExpressionForRuntime(
              clean,
              EMPTY_SET,
              EMPTY_SET,
              new Map(),
              EMPTY_SET,
              new Map([['$event', `${argsVar}[0]`]]),
            )
          : clean
        const body = rwExpr(withArgs, new Set([...locals, argsVar]), true)
        const updateCalls: string[] = []
        if (!useSignal && refUpdateFnMap && refUpdateFnMap.size > 0) {
          const assigned = collectAssignedRefsInExpr(clean, new Set(refUpdateFnMap.keys()), locals)
          for (const rName of assigned) {
            ctx.mutatedRefs?.add(rName)
            const fn = refUpdateFnMap.get(rName)
            if (fn && !updateCalls.includes(`${fn}()`)) updateCalls.push(`${fn}()`)
          }
        }
        const suffix = updateCalls.length > 0 ? `; ${updateCalls.join('; ')}` : ''
        handlerExpr = `(...${argsVar}) => { ${body}${suffix} }`
      }
    }

    const list = handlersByCb.get(cb.callbackName) ?? []
    list.push(handlerExpr)
    handlersByCb.set(cb.callbackName, list)
  }

  for (const [cbName, handlers] of handlersByCb) {
    const merged =
      handlers.length === 1
        ? handlers[0]!
        : `(...__args) => { ${handlers.map((h) => `(${h})(...__args)`).join('; ')} }`
    entries.push(cbName === merged ? cbName : `${cbName}: ${merged}`)
  }

  return {
    propsArgExpr: entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}',
    reactiveUpdates,
  }
}
