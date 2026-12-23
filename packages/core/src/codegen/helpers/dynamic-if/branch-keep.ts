import { hasDynamicMountNodes } from '../../../compiler/dynamic-mount/types.js'
import { NODE_TYPES, type TemplateElementNode } from '../../../sfc/parse.js'
import type { NestedIfBranch } from '../dynamic-for.js'
import type { SubtreeEmitState } from './subtree-emit.js'

export interface BranchKeep {
  nextVar: string
  idxVar: string
  patchVar: string
  nextExpr: string
}

/**
 * A nested `v-if` holding stateful children must not remount them when only their props change:
 * remember the mounted branch and re-run its patches while the condition still selects it.
 */
export function allocateBranchKeep(
  branches: readonly NestedIfBranch[],
  locals: ReadonlySet<string>,
  state: SubtreeEmitState,
): BranchKeep | undefined {
  if (!hasDynamicMountNodes(branches.map((br) => br.el))) return undefined
  const terms = branches.map((br, i) =>
    br.cond === null ? `${i}` : `(${state.rwExpr(br.cond, locals)}) ? ${i} : `,
  )
  return {
    nextVar: state.allocator.allocateNumbered('__nb'),
    idxVar: state.allocator.allocateNumbered('__bIdx'),
    patchVar: state.allocator.allocateNumbered('__bPatch'),
    nextExpr: `${terms.join('')}${branches.at(-1)!.cond === null ? '' : '-1'}`,
  }
}

/** Patching in place relies on the branch keeping the same top-level nodes for its whole life. */
export function hasFixedTopNodes(el: TemplateElementNode): boolean {
  if (el.tag !== 'template') return true
  return el.children.every(
    (c) =>
      c.type !== NODE_TYPES.ELEMENT ||
      (c.tag !== 'template' &&
        !c.props.some(
          (p) => p.type === NODE_TYPES.DIRECTIVE && (p.name === 'if' || p.name === 'for'),
        )),
  )
}

/** Declaration, early-return guard and first patch run surrounding a nested range rebuild. */
export function emitBranchKeep(
  keep: BranchKeep | undefined,
  indent: string,
): { keepDecl: string[]; keepGuard: string[]; keepRun: string[] } {
  if (!keep) return { keepDecl: [], keepGuard: [], keepRun: [] }
  const { idxVar, nextVar, patchVar, nextExpr } = keep
  return {
    keepDecl: [`${indent}let ${idxVar} = -1, ${patchVar} = null`],
    keepGuard: [
      `${indent}  const ${nextVar} = ${nextExpr}`,
      `${indent}  if (${patchVar} && ${nextVar} === ${idxVar}) { for (const __p of ${patchVar}) __p(); return }`,
      `${indent}  ${idxVar} = ${nextVar}; ${patchVar} = null`,
    ],
    keepRun: [`${indent}  for (const __p of ${patchVar} ?? []) __p()`],
  }
}
