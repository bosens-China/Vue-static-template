import { describe, expect, it } from 'vitest'
import { buildConfigTokenVars } from '../../src/utils/config.js'
import { getAvatarFontSize, getAvatarInitials, getAvatarMaxChars } from '../../src/utils/display.js'
import { getLuIconElements, LU_ICON_NAMES } from '../../src/utils/icons.js'
import { buildPaginationModel, clampPage } from '../../src/utils/pagination.js'
import { clampRangeValue, computeRangePercent } from '../../src/utils/range.js'
import { filterAndSortRows, paginateRows } from '../../src/utils/table.js'
import { validateFieldValue, validateFormRecord } from '../../src/utils/validate.js'

describe('core utility helpers', () => {
  it('computes clamped pagination pages and ellipsis slots cleanly', () => {
    expect(clampPage(0, 10)).toBe(1)
    expect(clampPage(15, 10)).toBe(10)
    expect(clampPage(4, 10)).toBe(4)
    expect(clampPage(Number.NaN, 10)).toBe(1)
    expect(clampPage(Number.POSITIVE_INFINITY, 10)).toBe(1)

    expect(buildPaginationModel(1, 5).items.map((i) => (i.type === 'page' ? i.page : '…'))).toEqual(
      [1, 2, 3, 4, 5],
    )
    expect(
      buildPaginationModel(7, 14).items.map((i) => (i.type === 'page' ? i.page : '…')),
    ).toEqual([1, '…', 6, 7, 8, '…', 14])
    expect(
      buildPaginationModel(1, 50).items.map((i) => (i.type === 'page' ? i.page : '…')),
    ).toEqual([1, 2, 3, 4, 5, '…', 50])
    expect(
      buildPaginationModel(50, 50).items.map((i) => (i.type === 'page' ? i.page : '…')),
    ).toEqual([1, '…', 46, 47, 48, 49, 50])
  })

  it('enforces required, email, slug, number, password, phone, and checkbox rules', () => {
    expect(validateFieldValue('', { name: 'title', label: '标题', required: true }).valid).toBe(
      false,
    )
    expect(
      validateFieldValue('bad-email', { name: 'email', label: '邮箱', type: 'email' }).valid,
    ).toBe(false)
    expect(
      validateFieldValue('dev@lulu.ui', { name: 'email', label: '邮箱', type: 'email' }).valid,
    ).toBe(true)
    expect(
      validateFieldValue('LuLu_Bad', { name: 'slug', label: '标识', type: 'slug' }).valid,
    ).toBe(false)
    expect(
      validateFieldValue('lu-button', { name: 'slug', label: '标识', type: 'slug' }).valid,
    ).toBe(true)
    expect(validateFieldValue(false, { name: 'agree', label: '协议', required: true }).valid).toBe(
      false,
    )
    expect(
      validateFieldValue('105', { name: 'pct', label: '比例', type: 'number', min: 0, max: 100 })
        .valid,
    ).toBe(false)
    expect(
      validateFieldValue('abcdef', { name: 'pwd', label: '密码', type: 'password' }).valid,
    ).toBe(false)
    expect(
      validateFieldValue('abc12345', { name: 'pwd', label: '密码', type: 'password' }).valid,
    ).toBe(true)
    expect(
      validateFieldValue('13800138000', { name: 'phone', label: '手机号', type: 'phone' }).valid,
    ).toBe(true)
    expect(
      validateFieldValue('12345', { name: 'phone', label: '手机号', type: 'phone' }).valid,
    ).toBe(false)
  })

  it('checks cross-field matching and checkbox groups in validateFormRecord', () => {
    const res = validateFormRecord(
      {
        name: 'LuLu',
        password: 'pass1234',
        confirmPassword: 'pass9999',
        roles: ['viewer'],
      },
      [
        { name: 'name', label: '项目名', required: true, minLength: 3 },
        { name: 'password', label: '密码', required: true, type: 'password', minLength: 6 },
        {
          name: 'confirmPassword',
          label: '确认密码',
          required: true,
          matchField: 'password',
          matchMessage: '两次输入的密码不一致',
        },
        { name: 'roles', label: '权限角色', required: true, minChecked: 2 },
      ],
    )
    expect(res.valid).toBe(false)
    expect(res.firstErrorField).toBe('confirmPassword')
    expect(res.errors.confirmPassword).toBe('两次输入的密码不一致')
    expect(res.errors.roles).toMatch(/至少需要勾选 2 项/)
    expect(res.errorList.length).toBe(2)

    const ok = validateFormRecord(
      {
        name: 'LuLu',
        password: 'pass1234',
        confirmPassword: 'pass1234',
        roles: ['viewer', 'editor'],
      },
      [
        { name: 'name', label: '项目名', required: true, minLength: 3 },
        { name: 'password', label: '密码', required: true, type: 'password', minLength: 6 },
        { name: 'confirmPassword', label: '确认密码', required: true, matchField: 'password' },
        { name: 'roles', label: '权限角色', required: true, minChecked: 2 },
      ],
    )
    expect(ok.valid).toBe(true)
    expect(ok.errorList.length).toBe(0)
  })

  it('snaps range values to step and computes normalized percentages', () => {
    expect(clampRangeValue(120, 0, 100, 5)).toBe(100)
    expect(clampRangeValue(13, 0, 100, 5)).toBe(15)
    expect(clampRangeValue(Number.NaN, 10, 50, 5)).toBe(10)
    expect(clampRangeValue(30, 100, 0, 10)).toBe(30)
    expect(computeRangePercent(50, 0, 100)).toBe(50)
    expect(computeRangePercent(30, 20, 60)).toBe(25)
    expect(computeRangePercent(10, 10, 10)).toBe(0)
  })

  it('filters, sorts, and paginates table rows deterministically', () => {
    const rows = [
      { name: 'LuTable', js: 3200 },
      { name: 'LuButton', js: 0 },
      { name: 'LuDialog', js: 980 },
      { name: 'LuDrawer', js: 1120 },
      { name: 'LuForm', js: 2400 },
    ]
    const sorted = filterAndSortRows(rows, { sortKey: 'js', sortOrder: 'asc' })
    expect(sorted.map((r) => r.name)).toEqual([
      'LuButton',
      'LuDialog',
      'LuDrawer',
      'LuForm',
      'LuTable',
    ])
    const filtered = filterAndSortRows(rows, { query: 'dialog', searchKeys: ['name'] })
    expect(filtered.length).toBe(1)
    expect(filtered[0].name).toBe('LuDialog')

    const page2 = paginateRows(sorted, 2, 2)
    expect(page2.page).toBe(2)
    expect(page2.totalPages).toBe(3)
    expect(page2.start).toBe(3)
    expect(page2.end).toBe(4)
    expect(page2.items.map((r) => r.name)).toEqual(['LuDrawer', 'LuForm'])

    const emptyPage = paginateRows([], 3, 5)
    expect(emptyPage.page).toBe(1)
    expect(emptyPage.totalPages).toBe(1)
    expect(emptyPage.start).toBe(0)
    expect(emptyPage.end).toBe(0)
  })

  it('derives config tokens, validates icon registry, and computes avatar display helpers', () => {
    const derived = buildConfigTokenVars({ primaryColor: '#d97706' })
    expect(derived['--ui-focus-ring']).toBe('color-mix(in srgb, #d97706 28%, transparent)')
    expect(derived['--ui-list-selected']).toBe(
      'color-mix(in srgb, #d97706 14%, var(--ui-white, #ffffff))',
    )

    const overridden = buildConfigTokenVars({
      primaryColor: '#d97706',
      tokens: {
        '--ui-focus-ring': '0 0 0 3px rgba(217, 119, 6, 0.3)',
        'list-selected': '#fef3c7',
      },
    })
    expect(overridden['--ui-focus-ring']).toBe('0 0 0 3px rgba(217, 119, 6, 0.3)')
    expect(overridden['--ui-list-selected']).toBe('#fef3c7')

    expect(LU_ICON_NAMES.length).toBeGreaterThanOrEqual(55)
    for (const required of [
      'monitor',
      'star',
      'bookmark',
      'rss',
      'external-link',
      'calendar',
      'clock',
      'arrow-left',
      'arrow-right',
      'tag',
      'filter',
    ] as const) {
      expect(LU_ICON_NAMES).toContain(required)
    }
    for (const name of LU_ICON_NAMES) {
      expect(getLuIconElements(name).length).toBeGreaterThan(0)
    }

    expect(getAvatarInitials('清岚', getAvatarMaxChars(24))).toBe('岚')
    expect(getAvatarInitials('Alice Chen', getAvatarMaxChars(24))).toBe('A')
    expect(getAvatarInitials('清岚', getAvatarMaxChars(30))).toBe('清岚')
    expect(getAvatarInitials('Alice Chen', getAvatarMaxChars(38))).toBe('AC')
    expect(getAvatarFontSize(24)).toBe(12)
    expect(getAvatarFontSize(58)).toBe(21)
  })
})
