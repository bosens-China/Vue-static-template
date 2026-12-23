export interface DomBlockParentLike<N = unknown> {
  insertBefore?: (node: N, child: N | null) => unknown
  removeChild?: (node: N) => unknown
}

export interface DomBlockNodeLike {
  readonly parentNode: DomBlockParentLike<never> | null
  readonly nextSibling?: DomBlockNodeLike | null
}

export interface DomBlock<N extends DomBlockNodeLike = DomBlockNodeLike> {
  readonly nodes: readonly N[]
  readonly first: N | null
  readonly last: N | null
  moveBefore(parent: DomBlockParentLike<N> | null, anchor?: N | null): void
  remove(): void
  dispose(): void
}

export function removeDomNodes<N extends DomBlockNodeLike>(nodes: readonly N[]): void {
  for (const node of nodes) {
    ;(node.parentNode as DomBlockParentLike<N> | null)?.removeChild?.(node)
  }
}

export function disposeDomNodes<N extends DomBlockNodeLike>(
  nodes: readonly N[],
  stop?: () => void,
): void {
  try {
    stop?.()
  } finally {
    removeDomNodes(nodes)
  }
}

/* @__NO_SIDE_EFFECTS__ */
export function createDomBlock<N extends DomBlockNodeLike = DomBlockNodeLike>(
  nodes: readonly N[],
  stop?: () => void,
): DomBlock<N> {
  let stopFn = stop
  return {
    nodes,
    get first(): N | null {
      return nodes[0] ?? null
    },
    get last(): N | null {
      return nodes.length > 0 ? nodes[nodes.length - 1]! : null
    },
    moveBefore(parent: DomBlockParentLike<N> | null, anchor: N | null = null): void {
      if (!parent?.insertBefore || nodes.length === 0) return
      let cursor: N | null = anchor
      for (let i = nodes.length - 1; i >= 0; i--) {
        const node = nodes[i]!
        if (node.parentNode !== parent || (node.nextSibling ?? null) !== cursor) {
          parent.insertBefore(node, cursor)
        }
        cursor = node
      }
    },
    remove(): void {
      removeDomNodes(nodes)
    },
    dispose(): void {
      const fn = stopFn
      stopFn = undefined
      disposeDomNodes(nodes, fn)
    },
  }
}
