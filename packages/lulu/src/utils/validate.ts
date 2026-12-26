export interface FieldValidationRule {
  name: string
  label: string
  required?: boolean
  requiredMessage?: string
  minLength?: number
  maxLength?: number
  type?: 'text' | 'email' | 'url' | 'slug' | 'number' | 'phone' | 'password'
  min?: number
  max?: number
  pattern?: RegExp | string
  patternMessage?: string
  /** Cross-field equality check (e.g. confirmPassword matching password) */
  matchField?: string
  matchMessage?: string
  /** Minimum checked count for checkbox groups */
  minChecked?: number
  maxChecked?: number
  /** Preserve leading/trailing whitespace instead of trimming before validation (e.g. password inputs or textareas) */
  preserveWhitespace?: boolean
  /** Optional custom predicate returning an error string or empty string when valid */
  validator?: (value: FormFieldValue, allValues: Record<string, FormFieldValue>) => string
}

export type FormFieldValue = string | number | boolean | readonly string[]

export interface FieldValidationResult {
  valid: boolean
  message: string
}

export interface FormValidationResult {
  valid: boolean
  errors: Record<string, string>
  firstErrorField: string | null
  errorList: Array<{ field: string; label: string; message: string }>
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PHONE_RE = /^1[3-9]\d{9}$/

function compileSafePattern(pattern: RegExp | string): RegExp | null {
  try {
    if (pattern instanceof RegExp) {
      const safeFlags = pattern.flags.replace(/[gy]/g, '')
      return new RegExp(pattern.source, safeFlags)
    }
    return new RegExp(pattern)
  } catch {
    return null
  }
}

function shouldPreserveWhitespace(rule: FieldValidationRule): boolean {
  return rule.type === 'password' || rule.preserveWhitespace === true
}

function validateMatchAndCustom(
  str: string,
  rule: FieldValidationRule,
  allValues: Record<string, FormFieldValue>,
): FieldValidationResult | null {
  if (rule.matchField) {
    const targetRaw = String(allValues[rule.matchField] ?? '')
    const targetVal = shouldPreserveWhitespace(rule) ? targetRaw : targetRaw.trim()
    if (str !== targetVal) {
      return {
        valid: false,
        message: rule.matchMessage ?? `${rule.label}与目标字段不一致`,
      }
    }
  }

  if (rule.validator) {
    const msg = rule.validator(str, allValues)
    if (msg) {
      return { valid: false, message: msg }
    }
  }

  return null
}

export function validateFieldValue(
  rawValue: FormFieldValue,
  rule: FieldValidationRule,
  allValues: Record<string, FormFieldValue> = {},
): FieldValidationResult {
  if (Array.isArray(rawValue)) {
    const count = rawValue.length
    if (rule.required && count === 0) {
      return { valid: false, message: rule.requiredMessage ?? `请至少选择一项${rule.label}` }
    }
    if (rule.minChecked !== undefined && count < rule.minChecked) {
      return { valid: false, message: `${rule.label}至少需要勾选 ${rule.minChecked} 项` }
    }
    if (rule.maxChecked !== undefined && count > rule.maxChecked) {
      return { valid: false, message: `${rule.label}最多只能勾选 ${rule.maxChecked} 项` }
    }
    if (rule.validator) {
      const msg = rule.validator(rawValue, allValues)
      if (msg) {
        return { valid: false, message: msg }
      }
    }
    return { valid: true, message: '' }
  }

  if (typeof rawValue === 'boolean') {
    if (rule.required && !rawValue) {
      return {
        valid: false,
        message: rule.requiredMessage ?? `请先勾选${rule.label}`,
      }
    }
    if (rule.validator) {
      const msg = rule.validator(rawValue, allValues)
      if (msg) {
        return { valid: false, message: msg }
      }
    }
    return { valid: true, message: '' }
  }

  const rawStr = String(rawValue ?? '')
  const str = shouldPreserveWhitespace(rule) ? rawStr : rawStr.trim()

  if (rule.required && str.length === 0) {
    return {
      valid: false,
      message: rule.requiredMessage ?? `请填写${rule.label}`,
    }
  }

  if (str.length === 0) {
    return validateMatchAndCustom(str, rule, allValues) ?? { valid: true, message: '' }
  }

  if (rule.minLength !== undefined && str.length < rule.minLength) {
    return {
      valid: false,
      message: `${rule.label}至少需要 ${rule.minLength} 个字符`,
    }
  }

  if (rule.maxLength !== undefined && str.length > rule.maxLength) {
    return {
      valid: false,
      message: `${rule.label}不能超过 ${rule.maxLength} 个字符`,
    }
  }

  if (rule.type === 'email' && !EMAIL_RE.test(str)) {
    return { valid: false, message: '请输入有效的电子邮箱地址' }
  }

  if (rule.type === 'url' && !URL_RE.test(str)) {
    return { valid: false, message: '请输入以 http:// 或 https:// 开头的有效地址' }
  }

  if (rule.type === 'slug' && !SLUG_RE.test(str)) {
    return { valid: false, message: `${rule.label}仅支持小写字母、数字与连字符` }
  }

  if (rule.type === 'phone' && !PHONE_RE.test(str)) {
    return { valid: false, message: '请输入有效的 11 位中国大陆手机号' }
  }

  if (rule.type === 'password' && (!/[A-Za-z]/.test(str) || !/\d/.test(str))) {
    return { valid: false, message: `${rule.label}需同时包含字母与数字` }
  }

  if (rule.type === 'number') {
    const num = Number(str)
    if (!Number.isFinite(num)) {
      return { valid: false, message: `${rule.label}必须为有效数字` }
    }
    if (rule.min !== undefined && num < rule.min) {
      return { valid: false, message: `${rule.label}不能小于 ${rule.min}` }
    }
    if (rule.max !== undefined && num > rule.max) {
      return { valid: false, message: `${rule.label}不能大于 ${rule.max}` }
    }
  }

  if (rule.pattern) {
    const regex = compileSafePattern(rule.pattern)
    if (regex && !regex.test(str)) {
      return {
        valid: false,
        message: rule.patternMessage ?? `${rule.label}格式不正确`,
      }
    }
  }

  return validateMatchAndCustom(str, rule, allValues) ?? { valid: true, message: '' }
}

export function validateFormRecord(
  values: Record<string, FormFieldValue>,
  rules: readonly FieldValidationRule[],
): FormValidationResult {
  const errors: Record<string, string> = {}
  const errorList: Array<{ field: string; label: string; message: string }> = []
  let firstErrorField: string | null = null

  for (const rule of rules) {
    const res = validateFieldValue(values[rule.name] ?? '', rule, values)
    if (!res.valid) {
      errors[rule.name] = res.message
      errorList.push({ field: rule.name, label: rule.label, message: res.message })
      if (firstErrorField === null) {
        firstErrorField = rule.name
      }
    }
  }

  return {
    valid: firstErrorField === null,
    errors,
    firstErrorField,
    errorList,
  }
}
