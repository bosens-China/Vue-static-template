import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildConfigTokenVars, serializeConfigStyle } from '../../src/utils/config.js'
import { validateFieldValue, validateFormRecord } from '../../src/utils/validate.js'

const readSrc = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')

describe('LuForm', () => {
  it('enforces required, slug, email, password, and cross-field match', () => {
    expect(validateFieldValue('', { name: 'slug', required: true, label: '标识' }).valid).toBe(
      false,
    )
    expect(
      validateFieldValue('lulu-docs', {
        name: 'slug',
        label: '标识',
        type: 'slug',
        required: true,
      }).valid,
    ).toBe(true)
    expect(
      validateFieldValue('INVALID SLUG!', {
        name: 'slug',
        label: '标识',
        type: 'slug',
        required: true,
      }).valid,
    ).toBe(false)
    expect(
      validateFieldValue('dev@lulu.ui', {
        name: 'email',
        label: '邮箱',
        type: 'email',
        required: true,
      }).valid,
    ).toBe(true)
    expect(
      validateFieldValue('abc123', {
        name: 'password',
        label: '密码',
        type: 'password',
        minLength: 6,
      }).valid,
    ).toBe(true)

    const mismatch = validateFormRecord({ password: 'pass123', confirmPassword: 'other' }, [
      { name: 'password', label: '密码', type: 'password', minLength: 6, required: true },
      {
        name: 'confirmPassword',
        label: '确认密码',
        matchField: 'password',
        matchMessage: '两次密码不一致',
      },
    ])
    expect(mismatch.valid).toBe(false)
    expect(mismatch.errors.confirmPassword).toBe('两次密码不一致')
  })

  it('catches empty matchField/validator, strips g/y regex flags, handles bad regex, and preserves password whitespace', () => {
    const emptyConfirm = validateFormRecord({ password: 'pass123', confirmPassword: '' }, [
      { name: 'password', label: '密码', type: 'password', minLength: 6 },
      {
        name: 'confirmPassword',
        label: '确认密码',
        matchField: 'password',
        matchMessage: '请再次输入密码',
      },
    ])
    expect(emptyConfirm.valid).toBe(false)
    expect(emptyConfirm.errors.confirmPassword).toBe('请再次输入密码')

    const bothEmpty = validateFormRecord({ password: '', confirmPassword: '' }, [
      { name: 'password', label: '密码', type: 'password' },
      { name: 'confirmPassword', label: '确认密码', matchField: 'password' },
    ])
    expect(bothEmpty.valid).toBe(true)

    const customEmpty = validateFieldValue(
      '',
      {
        name: 'note',
        label: '备注',
        validator: (val, all) => (all.requireNote && !val ? '勾选后必须填写备注' : ''),
      },
      { requireNote: true },
    )
    expect(customEmpty.valid).toBe(false)
    expect(customEmpty.message).toBe('勾选后必须填写备注')

    const globalRule = { name: 'code', label: '编码', pattern: /^[a-z]+$/g }
    expect(validateFieldValue('abc', globalRule).valid).toBe(true)
    expect(validateFieldValue('abc', globalRule).valid).toBe(true)
    expect(validateFieldValue('abc', globalRule).valid).toBe(true)

    expect(() => {
      const res = validateFieldValue('abc', { name: 'bad', label: '测试', pattern: '[unclosed(' })
      expect(res.valid).toBe(true)
    }).not.toThrow()

    expect(
      validateFieldValue('  ab12', {
        name: 'pwd',
        label: '密码',
        type: 'password',
        minLength: 6,
      }).valid,
    ).toBe(true)
    expect(
      validateFieldValue(
        ' abc123 ',
        {
          name: 'confirm',
          label: '确认密码',
          type: 'password',
          matchField: 'password',
        },
        { password: 'abc123' },
      ).valid,
    ).toBe(false)
    expect(
      validateFieldValue(
        'abc123 ',
        {
          name: 'confirm',
          label: '确认密码',
          preserveWhitespace: true,
          matchField: 'password',
        },
        { password: 'abc123' },
      ).valid,
    ).toBe(false)
    expect(
      validateFieldValue('  abc  ', {
        name: 'bio',
        label: '简介',
        preserveWhitespace: true,
        minLength: 7,
      }).valid,
    ).toBe(true)
  })

  it('reuses buildConfigTokenVars and cascades CSS hooks without double-shrinking buttons', () => {
    expect(buildConfigTokenVars({ size: 'sm' })).toEqual({
      '--ui-component-height': '32px',
      '--ui-font': '13px',
      '--ui-space': '8px',
      '--ui-space-md': '8px',
    })
    expect(
      serializeConfigStyle({ size: 'lg', tokens: { '--lu-form-item-label-width': '140px' } }),
    ).toBe(
      '--ui-component-height: 46px; --ui-font: 15px; --ui-space: 16px; --ui-space-md: 16px; --lu-form-item-label-width: 140px',
    )
    expect(serializeConfigStyle({})).toBeUndefined()

    const formSource = readSrc('components/form/LuForm.vue')
    expect(formSource.split(/\r?\n/).length).toBeLessThanOrEqual(400)

    for (const needle of [
      'size?: LuSize',
      "layout?: 'vertical' | 'horizontal'",
      'labelWidth?: string',
      'disabled?: boolean',
      'serializeConfigStyle',
      '.lu-form--sm',
      '.lu-form--md',
      '.lu-form--lg',
      '.lu-form--horizontal',
      '--lu-checkbox-size: 15px',
      '--lu-radio-size: 15px',
      '--lu-switch-width: 36px',
      '--lu-switch-height: 20px',
      '<fieldset class="lu-form-fields" :disabled="disabled || undefined">',
    ]) {
      expect(formSource, `LuForm.vue missing expected token/hook: ${needle}`).toContain(needle)
    }

    expect(formSource).not.toContain(':size="size"')
  })

  it('wires :rules / :schema with stale-run guards and keeps LuFormItem hooks 0 B JS', () => {
    const form = readSrc('components/form/LuForm.vue')
    const item = readSrc('components/form-item/LuFormItem.vue')
    const dom = readSrc('utils/form-dom.ts')

    for (const needle of [
      'rules?: LuFormRules',
      'schema?: LuStandardSchema',
      'validateFieldWithRules',
      'validateWithStandardSchema',
      'findMatchDependents',
      'latestRun',
      'submitToken',
      "'submit', schemaResult?.errors",
    ]) {
      expect(form, `LuForm.vue missing: ${needle}`).toContain(needle)
    }
    expect(form.split(/\r?\n/).length).toBeLessThanOrEqual(400)

    for (const needle of [
      'name?: string',
      ':data-lu-field="name || undefined"',
      ':data-lu-label="label || undefined"',
      "[data-lu-invalid='true']",
    ]) {
      expect(item, `LuFormItem.vue missing: ${needle}`).toContain(needle)
    }
    expect(item).not.toMatch(/ref\(|computed\(|watch\(|onMounted/)

    expect(dom).toContain('data-lu-invalid')
    expect(dom).toContain('luErrFor')
  })
})
