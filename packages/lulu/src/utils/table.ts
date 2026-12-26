export type SortOrder = '' | 'asc' | 'desc'

export interface LuTableColumn {
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
  mono?: boolean
  width?: string
}

export interface TableFilterSortOptions<T> {
  query?: string
  searchKeys?: readonly (keyof T)[]
  sortKey?: keyof T | ''
  sortOrder?: SortOrder
}

export interface PaginatedRowsResult<T> {
  page: number
  pageSize: number
  total: number
  totalPages: number
  start: number
  end: number
  items: T[]
}

export function filterAndSortRows<T extends Record<string, unknown>>(
  rows: readonly T[],
  options: TableFilterSortOptions<T>,
): T[] {
  const query = (options.query ?? '').trim().toLowerCase()
  const searchKeys = options.searchKeys ?? []

  const filtered = query
    ? rows.filter((row) => {
        const keys = searchKeys.length > 0 ? searchKeys : (Object.keys(row) as (keyof T)[])
        return keys.some((key) => {
          const val = row[key]
          if (val === null || val === undefined) {
            return false
          }
          return String(val).toLowerCase().includes(query)
        })
      })
    : [...rows]

  const { sortKey, sortOrder } = options
  if (!sortKey || !sortOrder) {
    return filtered
  }

  const direction = sortOrder === 'asc' ? 1 : -1
  return filtered.sort((a, b) => {
    const av = a[sortKey]
    const bv = b[sortKey]
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * direction
    }
    return String(av ?? '').localeCompare(String(bv ?? ''), 'zh-CN', { numeric: true }) * direction
  })
}

export function paginateRows<T>(
  rows: readonly T[],
  page: number,
  pageSize: number,
): PaginatedRowsResult<T> {
  const safeSize = Math.max(1, Math.floor(pageSize))
  const total = rows.length
  const totalPages = Math.max(1, Math.ceil(total / safeSize))
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)))
  const startIndex = (safePage - 1) * safeSize
  const items = rows.slice(startIndex, startIndex + safeSize)
  const start = total === 0 ? 0 : startIndex + 1
  const end = total === 0 ? 0 : startIndex + items.length

  return {
    page: safePage,
    pageSize: safeSize,
    total,
    totalPages,
    start,
    end,
    items,
  }
}
