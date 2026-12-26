import { describe, expect, it } from 'vitest'
import {
  findMatchDependents,
  hasRuleTrigger,
  LU_RULE_MESSAGES,
  normalizeRules,
  pickRulesForTrigger,
  validateFieldWithRules,
  type LuFormRule,
} from '../../src/utils/form-rules.js'
import {
  validateWithStandardSchema,
  type LuStandardSchema,
} from '../../src/utils/standard-schema.js'

const check = (
  label: string,
  value: Parameters<typeof validateFieldWithRules>[0]['value'],
  rules: LuFormRule[],
  allValues = {},
) => validateFieldWithRules({ name: 'field', label, value, rules, allValues })

describe('form-rules & standard-schema', () => {
  it('applies Chinese default messages for required, type, min/max, enum and pattern', async () => {
    expect((await check('邮箱', '', [{ required: true }])).message).toBe('请填写邮箱')
    expect((await check('邮箱', 'bad', [{ type: 'email' }])).message).toBe(
      '邮箱不是有效的电子邮箱地址',
    )
    expect((await check('邮箱', '', [{ type: 'email' }])).valid).toBe(true)
    expect((await check('邮箱', 'dev@lulu.ui', [{ type: 'email', required: true }])).valid).toBe(
      true,
    )
    expect((await check('密码', 'ab', [{ required: true }, { min: 6 }])).message).toBe(
      '密码至少需要 6 个字符',
    )
    expect((await check('昵称', 'abcdefgh', [{ max: 5 }])).message).toBe('昵称不能超过 5 个字符')
    expect((await check('年龄', '105', [{ type: 'number', max: 100 }])).message).toBe(
      '年龄不能大于 100',
    )
    expect((await check('年龄', '18', [{ type: 'integer', min: 0, max: 100 }])).valid).toBe(true)
    expect((await check('年龄', '1.5', [{ type: 'integer' }])).message).toBe('年龄必须是整数')
    expect((await check('状态', 'z', [{ type: 'enum', enum: ['a', 'b'] }])).message).toBe(
      '状态必须是 a, b 其中之一',
    )
    expect((await check('标识', 'Bad Slug', [{ pattern: /^[a-z-]+$/ }])).message).toBe(
      '标识格式不正确',
    )
    expect(
      (await check('标识', 'bad', [{ pattern: '^[a-z-]+$', message: '仅限小写' }])).valid,
    ).toBe(true)
    expect((await check('备注', '   ', [{ required: true, whitespace: true }])).valid).toBe(false)
  })

  it('honors custom message, first-failure order, boolean and checkbox-group values', async () => {
    const res = await check('用户名', '', [
      { required: true, message: '请输入用户名' },
      { min: 3, message: '太短' },
    ])
    expect(res.message).toBe('请输入用户名')
    expect((await check('协议', false, [{ required: true }])).message).toBe('请先勾选协议')
    expect((await check('协议', true, [{ required: true }])).valid).toBe(true)
    expect((await check('特性', [], [{ required: true }])).message).toBe('请至少选择一项特性')
    expect((await check('特性', ['a'], [{ minChecked: 2 }])).message).toBe('特性至少需要勾选 2 项')
    expect(
      (await check('特性', ['a', 'b', 'c'], [{ maxChecked: 2, message: '最多 2 项' }])).message,
    ).toBe('最多 2 项')
    expect((await check('特性', ['a', 'b'], [{ required: true, minChecked: 2 }])).valid).toBe(true)
  })

  it('supports matchField sugar plus sync and async validators', async () => {
    const mismatch = await check(
      '确认密码',
      'x',
      [{ matchField: 'password', matchMessage: '两次密码不一致' }],
      { password: 'y' },
    )
    expect(mismatch.message).toBe('两次密码不一致')
    const emptyConfirm = await check('确认密码', '', [{ matchField: 'password' }], {
      password: 'y',
    })
    expect(emptyConfirm.valid).toBe(false)
    expect(
      (await check('确认密码', 'y', [{ matchField: 'password' }], { password: 'y' })).valid,
    ).toBe(true)

    const taken = await check('用户名', 'admin', [
      {
        validator: async (value) =>
          new Promise((resolve) =>
            setTimeout(() => resolve(value === 'admin' ? '用户名已被占用' : ''), 5),
          ),
      },
    ])
    expect(taken).toEqual({ valid: false, message: '用户名已被占用' })
    expect((await check('用户名', 'bob', [{ validator: async () => '' }])).valid).toBe(true)
    expect(
      (await check('X', 'v', [{ validator: () => false, message: '自定义失败' }])).message,
    ).toBe('自定义失败')
    expect(
      (
        await check('X', 'v', [
          {
            validator: () => {
              throw new Error('抛错')
            },
          },
        ])
      ).message,
    ).toBe('抛错')
    expect(
      (
        await check('X', 'v', [{ validator: (_v, all) => (all.other ? '' : '依赖字段缺失') }], {
          other: 'ok',
        })
      ).valid,
    ).toBe(true)
  })

  it('normalizes rules, filters by trigger, and finds matchField dependents', () => {
    const rules = {
      password: { required: true },
      confirm: [{ matchField: 'password' }, { trigger: 'blur' as const, required: true }],
    }
    expect(normalizeRules(rules, 'missing')).toBeUndefined()
    expect(normalizeRules(rules, 'password')?.length).toBe(1)
    const confirmRules = normalizeRules(rules, 'confirm') ?? []
    expect(pickRulesForTrigger(confirmRules, 'input').length).toBe(1)
    expect(pickRulesForTrigger(confirmRules, 'blur').length).toBe(2)
    expect(pickRulesForTrigger(confirmRules, 'submit').length).toBe(2)
    expect(hasRuleTrigger(confirmRules, 'blur')).toBe(true)
    expect(hasRuleTrigger(confirmRules, 'input')).toBe(false)
    expect(findMatchDependents(rules, 'password')).toEqual(['confirm'])
    expect(typeof LU_RULE_MESSAGES.required).toBe('string')
  })

  it('maps Standard Schema issues to field names, root messages, and thrown errors', async () => {
    const schema: LuStandardSchema = {
      '~standard': {
        version: 1,
        vendor: 'mock',
        validate: async (input) => {
          const values = input as Record<string, string>
          const issues = []
          if (!values.email?.includes('@'))
            issues.push({ message: '邮箱格式错误', path: ['email'] })
          if (values.email === 'x') issues.push({ message: '重复', path: [{ key: 'email' }] })
          if (values.name === 'root') issues.push({ message: '整体校验失败' })
          return issues.length ? { issues } : { value: values }
        },
      },
    }
    const bad = await validateWithStandardSchema(schema, { email: 'x', name: 'root' })
    expect(bad.valid).toBe(false)
    expect(bad.errors).toEqual({ email: '邮箱格式错误' })
    expect(bad.rootMessage).toBe('整体校验失败')
    expect((await validateWithStandardSchema(schema, { email: 'a@b.c', name: 'ok' })).valid).toBe(
      true,
    )

    const throwing: LuStandardSchema = {
      '~standard': {
        version: 1,
        vendor: 'mock',
        validate: () => {
          throw new Error('schema 崩溃')
        },
      },
    }
    const crashed = await validateWithStandardSchema(throwing, {})
    expect(crashed.valid).toBe(false)
    expect(crashed.rootMessage).toBe('schema 崩溃')
  })

  it('preserves type: any and custom validator/minChecked on non-string values', async () => {
    const customPass = await check(
      '标签',
      ['a'],
      [{ type: 'any', message: '自定义错误', validator: () => true }],
    )
    expect(customPass.valid).toBe(true)

    const customFail = await check(
      '标签',
      ['a'],
      [{ type: 'any', message: '自定义错误', validator: () => false }],
    )
    expect(customFail.valid).toBe(false)
    expect(customFail.message).toBe('自定义错误')

    const checkedPass = await check(
      '特性',
      ['a', 'b'],
      [{ type: 'any', minChecked: 2, message: '至少选 2 项' }],
    )
    expect(checkedPass.valid).toBe(true)

    const requiredEmpty = await check('标签', '', [{ type: 'any', required: true }])
    expect(requiredEmpty.valid).toBe(false)
    expect(requiredEmpty.message).toBe('请填写标签')

    const requiredFilled = await check('标签', 'ok', [{ type: 'any', required: true }])
    expect(requiredFilled.valid).toBe(true)
  })
})
