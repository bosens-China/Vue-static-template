import * as AsyncValidatorModule from 'async-validator'
import type { Rules, RuleItem, ValidateMessages } from 'async-validator'
import type { FieldValidationResult, FormFieldValue } from './validate.js'

export type LuFormRuleTrigger = 'blur' | 'input' | 'submit'

export type LuFormRuleType =
  | 'string'
  | 'number'
  | 'integer'
  | 'float'
  | 'boolean'
  | 'array'
  | 'regexp'
  | 'email'
  | 'url'
  | 'hex'
  | 'enum'
  | 'pattern'
  | 'any'

/** Return `string` (error message), `false` (use rule message), `void`/`true` (valid) or throw / reject. */
export type LuFormRuleValidatorResult = string | boolean | void | Error
export type LuFormRuleValidator = (
  value: FormFieldValue,
  allValues: Record<string, FormFieldValue>,
  rule: LuFormRule,
) => LuFormRuleValidatorResult | Promise<LuFormRuleValidatorResult>

/** Ant Design / async-validator style rule. */
export interface LuFormRule {
  required?: boolean
  message?: string
  type?: LuFormRuleType
  min?: number
  max?: number
  len?: number
  pattern?: RegExp | string
  enum?: ReadonlyArray<string | number | boolean | null | undefined>
  whitespace?: boolean
  transform?: (value: FormFieldValue) => FormFieldValue
  /** Restrict this rule to one event. Omitted rules run on every event; submit always runs all rules. */
  trigger?: LuFormRuleTrigger
  /** Sugar: value must equal `allValues[matchField]` (e.g. confirm password). */
  matchField?: string
  matchMessage?: string
  /** Checkbox group: minimum / maximum number of checked items. */
  minChecked?: number
  maxChecked?: number
  validator?: LuFormRuleValidator
}

export type LuFormRules = Record<string, LuFormRule | readonly LuFormRule[]>

/** Idiomatic Chinese defaults; `%s` is replaced by the field label. */
export const LU_RULE_MESSAGES: ValidateMessages = {
  default: '%s校验失败',
  required: '请填写%s',
  enum: '%s必须是 %s 其中之一',
  whitespace: '%s不能为空白字符',
  date: { format: '%s日期格式不正确', parse: '%s无法解析为日期', invalid: '%s不是有效日期' },
  types: {
    string: '%s必须是文本',
    method: '%s必须是函数',
    array: '%s必须是数组',
    object: '%s必须是对象',
    number: '%s必须是数字',
    date: '%s必须是日期',
    boolean: '%s必须是布尔值',
    integer: '%s必须是整数',
    float: '%s必须是小数',
    regexp: '%s不是有效的正则表达式',
    email: '%s不是有效的电子邮箱地址',
    url: '%s不是有效的网址（需以 http:// 或 https:// 开头）',
    hex: '%s必须是十六进制值',
  },
  string: {
    len: '%s长度必须为 %s 个字符',
    min: '%s至少需要 %s 个字符',
    max: '%s不能超过 %s 个字符',
    range: '%s长度需在 %s 到 %s 个字符之间',
  },
  number: {
    len: '%s必须等于 %s',
    min: '%s不能小于 %s',
    max: '%s不能大于 %s',
    range: '%s需在 %s 到 %s 之间',
  },
  array: {
    len: '%s必须选择 %s 项',
    min: '%s至少需要选择 %s 项',
    max: '%s最多只能选择 %s 项',
    range: '%s需选择 %s 到 %s 项',
  },
  pattern: { mismatch: '%s格式不正确' },
}

type SchemaCtor = new (rules: Rules) => {
  messages(messages: ValidateMessages): void
  validate(source: Record<string, unknown>, option: Record<string, unknown>): Promise<unknown>
}

/** async-validator ships CJS for Node (`default.default`) and ESM for bundlers (`default`). */
function resolveSchemaCtor(): SchemaCtor {
  const mod = AsyncValidatorModule as unknown as { default?: unknown; Schema?: unknown }
  const direct = mod.default
  const nested = (direct as { default?: unknown } | undefined)?.default
  return (typeof direct === 'function' ? direct : (nested ?? mod.Schema)) as SchemaCtor
}

const NUMERIC_TYPES = new Set<string>(['number', 'integer', 'float'])

export function normalizeRules(
  rules: LuFormRules | undefined,
  name: string,
): LuFormRule[] | undefined {
  const raw = rules?.[name]
  if (!raw) {
    return undefined
  }
  return Array.isArray(raw) ? [...(raw as readonly LuFormRule[])] : [raw as LuFormRule]
}

export function pickRulesForTrigger(
  rules: readonly LuFormRule[],
  trigger: LuFormRuleTrigger,
): LuFormRule[] {
  return trigger === 'submit'
    ? [...rules]
    : rules.filter((r) => !r.trigger || r.trigger === trigger)
}

export function hasRuleTrigger(
  rules: readonly LuFormRule[] | undefined,
  trigger: LuFormRuleTrigger,
): boolean {
  return Boolean(rules?.some((r) => r.trigger === trigger))
}

/** Names of fields whose rules compare against `targetName` via `matchField`. */
export function findMatchDependents(rules: LuFormRules | undefined, targetName: string): string[] {
  if (!rules) {
    return []
  }
  return Object.keys(rules).filter((name) =>
    (normalizeRules(rules, name) ?? []).some((r) => r.matchField === targetName),
  )
}

type CustomCheck = (value: FormFieldValue) => string | void | Promise<string | void>

function describeValidatorResult(out: LuFormRuleValidatorResult, fallback: string): string {
  if (typeof out === 'string') {
    return out
  }
  if (out instanceof Error) {
    return out.message || fallback
  }
  return out === false ? fallback : ''
}

function buildCustomChecks(
  rule: LuFormRule,
  label: string,
  allValues: Record<string, FormFieldValue>,
  needsRequiredCheck: boolean,
): CustomCheck[] {
  const checks: CustomCheck[] = []
  const fail = rule.message

  if (needsRequiredCheck) {
    checks.push((value) => {
      if (typeof value === 'boolean') {
        return value ? undefined : (fail ?? `请先勾选${label}`)
      }
      if (Array.isArray(value)) {
        return value.length === 0 ? (fail ?? `请至少选择一项${label}`) : undefined
      }
      const isEmptyString =
        typeof value === 'string' && (rule.whitespace ? value.trim() === '' : value === '')
      return isEmptyString || value === null || value === undefined
        ? (fail ?? `请填写${label}`)
        : undefined
    })
  }
  if (rule.matchField) {
    const target = rule.matchField
    checks.push((value) =>
      String(value ?? '') === String(allValues[target] ?? '')
        ? undefined
        : (rule.matchMessage ?? fail ?? `${label}与目标字段不一致`),
    )
  }
  if (rule.minChecked !== undefined || rule.maxChecked !== undefined) {
    checks.push((value) => {
      const count = Array.isArray(value) ? value.length : 0
      if (rule.minChecked !== undefined && count < rule.minChecked) {
        return fail ?? `${label}至少需要勾选 ${rule.minChecked} 项`
      }
      return rule.maxChecked !== undefined && count > rule.maxChecked
        ? (fail ?? `${label}最多只能勾选 ${rule.maxChecked} 项`)
        : undefined
    })
  }
  if (rule.validator) {
    const validator = rule.validator
    checks.push(async (value) => {
      try {
        const out = await validator(value, allValues, rule)
        return describeValidatorResult(out, fail ?? `${label}校验失败`) || undefined
      } catch (error) {
        return (error instanceof Error && error.message) || fail || `${label}校验失败`
      }
    })
  }
  return checks
}

function toAsyncRules(
  rule: LuFormRule,
  label: string,
  value: FormFieldValue,
  allValues: Record<string, FormFieldValue>,
): RuleItem[] {
  const isArray = Array.isArray(value)
  const isBoolean = typeof value === 'boolean'
  const explicitType = rule.type
  const type = explicitType ?? (isArray ? 'array' : isBoolean ? 'boolean' : undefined)
  const needsRequiredCheck =
    Boolean(rule.required) && (isArray || isBoolean || explicitType === 'any')
  const items: RuleItem[] = []

  const base: RuleItem = {}
  let hasBase = false
  const assign = <K extends keyof RuleItem>(key: K, val: RuleItem[K] | undefined) => {
    if (val !== undefined) {
      base[key] = val
      hasBase = true
    }
  }
  assign('required', rule.required && !needsRequiredCheck ? true : undefined)
  assign(
    'type',
    explicitType && explicitType !== 'any' ? (explicitType as RuleItem['type']) : undefined,
  )
  assign('min', rule.min)
  assign('max', rule.max)
  assign('len', rule.len)
  assign('pattern', rule.pattern)
  assign('enum', rule.enum ? [...rule.enum] : undefined)
  assign('whitespace', rule.whitespace)

  const userTransform = rule.transform
  const coerceNumber = type !== undefined && NUMERIC_TYPES.has(type)
  if (userTransform || coerceNumber) {
    base.transform = (raw) => {
      const next = userTransform ? userTransform(raw as FormFieldValue) : raw
      if (coerceNumber && typeof next === 'string') {
        return next.trim() === '' ? undefined : Number(next)
      }
      return next
    }
    hasBase = true
  }
  if (hasBase) {
    if (base.type === undefined) {
      if (explicitType === 'any') {
        base.type = 'any'
      } else if (isArray) {
        base.type = 'array'
      } else if (isBoolean) {
        base.type = 'boolean'
      }
    }
    if (rule.message !== undefined) {
      base.message = rule.message
    }
    items.push(base)
  }

  const checks = buildCustomChecks(rule, label, allValues, needsRequiredCheck)
  if (checks.length > 0) {
    items.push({
      asyncValidator: async (_rule, current) => {
        for (const check of checks) {
          const message = await check(current as FormFieldValue)
          if (message) {
            throw new Error(message)
          }
        }
      },
    })
  }
  return items
}

export interface ValidateFieldWithRulesOptions {
  name: string
  label: string
  value: FormFieldValue
  rules: readonly LuFormRule[]
  allValues?: Record<string, FormFieldValue>
}

/** Validate one field against Ant Design style rules (powered by async-validator). Never rejects. */
export async function validateFieldWithRules(
  options: ValidateFieldWithRulesOptions,
): Promise<FieldValidationResult> {
  const { name, value, rules, allValues = {} } = options
  const label = options.label || name
  const descriptor = rules.flatMap((rule) => toAsyncRules(rule, label, value, allValues))
  if (descriptor.length === 0) {
    return { valid: true, message: '' }
  }
  const Schema = resolveSchemaCtor()
  const schema = new Schema({ [label]: descriptor })
  schema.messages(LU_RULE_MESSAGES)
  try {
    await schema.validate({ [label]: value }, { first: true, suppressWarning: true })
    return { valid: true, message: '' }
  } catch (failure) {
    const errors = (failure as { errors?: Array<{ message?: string }> } | undefined)?.errors
    const message =
      errors?.[0]?.message ||
      (failure instanceof Error ? failure.message : '') ||
      `${label}校验失败`
    return { valid: false, message }
  }
}
