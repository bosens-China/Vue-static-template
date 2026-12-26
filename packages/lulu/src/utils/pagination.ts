export type PaginationItem =
  | {
      type: 'page'
      key: string
      page: number
      active: boolean
    }
  | {
      type: 'ellipsis'
      key: string
    }

export interface PaginationModel {
  currentPage: number
  totalPages: number
  hasPrev: boolean
  hasNext: boolean
  items: PaginationItem[]
}

export function clampPage(page: number, totalPages: number): number {
  const safeTotal = Math.max(1, Math.floor(totalPages))
  if (!Number.isFinite(page)) {
    return 1
  }
  return Math.min(safeTotal, Math.max(1, Math.floor(page)))
}

export function buildPaginationModel(
  page: number,
  totalPages: number,
  siblingCount = 1,
): PaginationModel {
  const safeTotal = Math.max(1, Math.floor(totalPages))
  const currentPage = clampPage(page, safeTotal)
  const siblings = Math.max(0, Math.floor(siblingCount))

  const items: PaginationItem[] = []
  const maxDirectPages = siblings * 2 + 5

  if (safeTotal <= maxDirectPages) {
    for (let p = 1; p <= safeTotal; p++) {
      items.push({ type: 'page', key: `p-${p}`, page: p, active: p === currentPage })
    }
  } else {
    const leftSibling = Math.max(currentPage - siblings, 2)
    const rightSibling = Math.min(currentPage + siblings, safeTotal - 1)
    const showLeftEllipsis = leftSibling > 2
    const showRightEllipsis = rightSibling < safeTotal - 1

    items.push({ type: 'page', key: 'p-1', page: 1, active: currentPage === 1 })

    if (!showLeftEllipsis && showRightEllipsis) {
      const leftRangeEnd = Math.max(3 + siblings * 2, rightSibling)
      for (let p = 2; p <= Math.min(leftRangeEnd, safeTotal - 1); p++) {
        items.push({ type: 'page', key: `p-${p}`, page: p, active: p === currentPage })
      }
      items.push({ type: 'ellipsis', key: 'ellipsis-right' })
    } else if (showLeftEllipsis && !showRightEllipsis) {
      items.push({ type: 'ellipsis', key: 'ellipsis-left' })
      const rightRangeStart = Math.min(safeTotal - (2 + siblings * 2), leftSibling)
      for (let p = Math.max(2, rightRangeStart); p <= safeTotal - 1; p++) {
        items.push({ type: 'page', key: `p-${p}`, page: p, active: p === currentPage })
      }
    } else {
      items.push({ type: 'ellipsis', key: 'ellipsis-left' })
      for (let p = leftSibling; p <= rightSibling; p++) {
        items.push({ type: 'page', key: `p-${p}`, page: p, active: p === currentPage })
      }
      items.push({ type: 'ellipsis', key: 'ellipsis-right' })
    }

    items.push({
      type: 'page',
      key: `p-${safeTotal}`,
      page: safeTotal,
      active: currentPage === safeTotal,
    })
  }

  return {
    currentPage,
    totalPages: safeTotal,
    hasPrev: currentPage > 1,
    hasNext: currentPage < safeTotal,
    items,
  }
}

export interface PaginatedSlice<T> {
  items: T[]
  currentPage: number
  totalPages: number
  totalItems: number
  startIndex: number
  endIndex: number
}

export function slicePageItems<T>(
  allItems: readonly T[],
  page: number,
  pageSize: number,
): PaginatedSlice<T> {
  const safeSize = Math.max(1, Math.floor(pageSize))
  const totalItems = allItems.length
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize))
  const currentPage = clampPage(page, totalPages)
  const startOffset = (currentPage - 1) * safeSize
  const items = allItems.slice(startOffset, startOffset + safeSize)

  return {
    items,
    currentPage,
    totalPages,
    totalItems,
    startIndex: totalItems === 0 ? 0 : startOffset + 1,
    endIndex: totalItems === 0 ? 0 : startOffset + items.length,
  }
}
