import type { ComponentRenderBindings } from '../../compiler/context.js'
import { buildEventListenerStatement } from '../dom-helpers.js'

export function buildListenerLines(
  bindings: ComponentRenderBindings,
  refUpdateFnMap: ReadonlyMap<string, string>,
  computedNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  resolveElVar: (name: string) => string,
  useSignalRuntime = false,
): string[] {
  const lines: string[] = []
  for (const mb of bindings.modelBindings) {
    const el = resolveElVar(mb.varName)
    const targetLhs = useSignalRuntime ? `${mb.targetVar}.value` : mb.targetVar
    const updateFn = useSignalRuntime ? undefined : refUpdateFnMap.get(mb.targetVar)
    const updateCall = updateFn ? `; ${updateFn}()` : ''
    if (mb.tag === 'input' && mb.inputType === 'checkbox') {
      lines.push(
        `${el}?.addEventListener('change', () => { ${targetLhs} = ${el}.checked${updateCall} })`,
      )
    } else if (mb.tag === 'input' && mb.inputType === 'radio') {
      lines.push(
        `${el}?.addEventListener('change', () => { if (${el}.checked) { ${targetLhs} = ${el}.value${updateCall} } })`,
      )
    } else if (mb.tag === 'select') {
      lines.push(
        `${el}?.addEventListener('change', () => { ${targetLhs} = ${el}.value${updateCall} })`,
      )
    } else if (mb.tag === 'input' && mb.inputType === 'number') {
      lines.push(
        `${el}?.addEventListener('input', () => { ${targetLhs} = ${el}.value === '' ? '' : Number(${el}.value)${updateCall} })`,
      )
    } else {
      lines.push(
        `${el}?.addEventListener('input', () => { ${targetLhs} = ${el}.value${updateCall} })`,
      )
    }
  }

  const emptySubs = new Map<string, unknown>()
  for (const eb of bindings.eventBindings) {
    const el = resolveElVar(eb.varName)
    const stmt = buildEventListenerStatement(
      el,
      eb.eventName,
      eb.handlerExpr,
      eb.modifiers,
      computedNames,
      templateRefNames,
      emptySubs,
    )
    lines.push(`if (${el}) ${stmt}`)
  }
  return lines
}
