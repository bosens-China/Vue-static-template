<script setup lang="ts">
import './LuForm.css'
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuButton from '../button/LuButton.vue'
import { serializeConfigStyle } from '../../../dist/utils/config.js'
import {
  buildNativeRule,
  clearFormErrors,
  collectFormValues,
  findControlByName,
  isFormControl,
  listFormControls,
  renderFieldError,
  resolveFieldLabel,
  type FormControl,
} from '../../../dist/utils/form-dom.js'
import {
  findMatchDependents,
  hasRuleTrigger,
  normalizeRules,
  pickRulesForTrigger,
  validateFieldWithRules,
  type LuFormRuleTrigger,
} from '../../../dist/utils/form-rules.js'
import { validateWithStandardSchema } from '../../../dist/utils/standard-schema.js'
import {
  validateFieldValue,
  type FieldValidationResult,
  type FormFieldValue,
} from '../../../dist/utils/validate.js'
import type { LuFormRules, LuSize, LuStandardSchema } from '../../../dist/types.js'

const {
  validateOn = 'blur',
  rules,
  schema,
  size,
  layout = 'vertical',
  labelWidth = '',
  disabled = false,
  submitText = '提交表单',
  resetText = '重置',
  showReset = true,
  showActions = true,
  showSummary = true,
} = defineProps<{
  validateOn?: 'blur' | 'input' | 'submit'
  rules?: LuFormRules
  schema?: LuStandardSchema
  size?: LuSize
  layout?: 'vertical' | 'horizontal'
  labelWidth?: string
  disabled?: boolean
  submitText?: string
  resetText?: string
  showReset?: boolean
  showActions?: boolean
  showSummary?: boolean
}>()

const emit = defineEmits<{
  validSubmit: [values: Record<string, FormFieldValue>]
  invalidSubmit: [message: string, errors: Record<string, string>]
  reset: []
}>()

defineSlots<{
  default?: () => unknown
  actions?: () => unknown
}>()

const formEl = useTemplateRef<HTMLFormElement>('formEl')
const errorTip = ref('')
const dirtyFields = new Set<string>()
const latestRun = new Map<string, number>()
let runCounter = 0
let submitToken = 0
const formStyle = computed(() =>
  serializeConfigStyle({
    size,
    tokens: labelWidth ? { '--lu-form-item-label-width': labelWidth } : undefined,
  }),
)

async function evaluateField(
  control: FormControl,
  values: Record<string, FormFieldValue>,
  trigger: LuFormRuleTrigger,
  schemaErrors?: Record<string, string>,
): Promise<FieldValidationResult> {
  const name = control.name
  const fieldRules = normalizeRules(rules, name)
  let res: FieldValidationResult
  if (fieldRules) {
    res = await validateFieldWithRules({
      name,
      label: resolveFieldLabel(control),
      value: values[name] ?? '',
      rules: pickRulesForTrigger(fieldRules, trigger),
      allValues: values,
    })
  } else {
    res = validateFieldValue(values[name] ?? '', buildNativeRule(control), values)
  }
  if (res.valid && schema) {
    const errors = schemaErrors ?? (await validateWithStandardSchema(schema, values)).errors
    if (errors[name]) {
      res = { valid: false, message: errors[name] }
    }
  }
  return res
}

/** Validate one control and render its error unless a newer run (or reset) superseded this one. */
async function validateAndRender(
  form: HTMLFormElement,
  control: FormControl,
  values: Record<string, FormFieldValue>,
  trigger: LuFormRuleTrigger,
  schemaErrors?: Record<string, string>,
): Promise<FieldValidationResult> {
  const runId = ++runCounter
  latestRun.set(control.name, runId)
  const res = await evaluateField(control, values, trigger, schemaErrors)
  if (latestRun.get(control.name) === runId) {
    renderFieldError(form, control, res.valid ? '' : res.message)
  }
  return res
}

function handleFieldBlur(event: Event) {
  const form = formEl.value
  if (
    disabled ||
    !form ||
    !isFormControl(event.target) ||
    !event.target.name ||
    event.target.disabled
  ) {
    return
  }
  const name = event.target.name
  if (validateOn === 'submit' && !hasRuleTrigger(normalizeRules(rules, name), 'blur')) {
    return
  }
  dirtyFields.add(name)
  validateAndRender(form, event.target, collectFormValues(form), 'blur')
}

function handleFieldInput(event: Event) {
  const form = formEl.value
  if (
    disabled ||
    !form ||
    !isFormControl(event.target) ||
    !event.target.name ||
    event.target.disabled
  ) {
    return
  }
  const name = event.target.name
  if (
    validateOn !== 'input' &&
    !dirtyFields.has(name) &&
    !hasRuleTrigger(normalizeRules(rules, name), 'input')
  ) {
    return
  }
  const values = collectFormValues(form)
  validateAndRender(form, event.target, values, 'input')
  const dependents = new Set(findMatchDependents(rules, name))
  form.querySelectorAll<HTMLElement>('[data-lu-match]').forEach((dep) => {
    if (isFormControl(dep) && dep.dataset.luMatch === name) {
      dependents.add(dep.name)
    }
  })
  for (const depName of dependents) {
    const dep = findControlByName(form, depName)
    if (dep && !dep.disabled && dirtyFields.has(depName)) {
      validateAndRender(form, dep, values, 'input')
    }
  }
}

async function handleSubmit() {
  const form = formEl.value
  if (!form || disabled) {
    return
  }
  const token = ++submitToken
  const values = collectFormValues(form)
  const seen = new Set<string>()
  const controls: FormControl[] = []
  for (const control of listFormControls(form)) {
    if (!seen.has(control.name)) {
      seen.add(control.name)
      controls.push(control)
    }
  }
  const schemaResult = schema ? await validateWithStandardSchema(schema, values) : null
  if (token !== submitToken) {
    return
  }
  const results = await Promise.all(
    controls.map((control) => {
      dirtyFields.add(control.name)
      return validateAndRender(form, control, values, 'submit', schemaResult?.errors ?? {})
    }),
  )
  if (token !== submitToken) {
    return
  }

  const errors: Record<string, string> = {}
  let firstInvalidControl: FormControl | null = null
  let firstErrorMsg = ''
  for (const [index, res] of results.entries()) {
    if (!res.valid) {
      errors[controls[index].name] = res.message
      if (!firstInvalidControl) {
        firstInvalidControl = controls[index]
        firstErrorMsg = res.message
      }
    }
  }
  for (const [key, msg] of Object.entries(schemaResult?.errors ?? {})) {
    if (!(key in errors) && msg) {
      errors[key] = msg
      firstErrorMsg ||= msg
    }
  }
  if (schemaResult?.rootMessage) {
    errors._form = schemaResult.rootMessage
    firstErrorMsg ||= schemaResult.rootMessage
  }

  const totalErrors = Object.keys(errors).length
  if (totalErrors > 0) {
    errorTip.value =
      totalErrors > 1 ? `${firstErrorMsg}（共 ${totalErrors} 项需修正）` : firstErrorMsg
    const switchBtn = firstInvalidControl?.classList.contains('lu-switch-native')
      ? firstInvalidControl
          .closest('.lu-switch-wrap')
          ?.querySelector<HTMLElement>('[role="switch"]')
      : null
    const focusTarget = switchBtn ?? firstInvalidControl
    focusTarget?.focus()
    emit('invalidSubmit', firstErrorMsg, errors)
    return
  }

  errorTip.value = ''
  emit('validSubmit', values)
}

function handleReset() {
  const form = formEl.value
  if (form) {
    clearFormErrors(form)
  }
  dirtyFields.clear()
  latestRun.clear()
  submitToken += 1
  errorTip.value = ''
  emit('reset')
}
</script>

<template>
  <form
    ref="formEl"
    class="lu-form"
    :class="[size ? `lu-form--${size}` : '', layout === 'horizontal' ? 'lu-form--horizontal' : '']"
    :style="formStyle"
    novalidate
    @submit.prevent="handleSubmit"
    @reset="handleReset"
    @focusout="handleFieldBlur"
    @input="handleFieldInput"
    @change="handleFieldInput"
  >
    <div v-if="showSummary && errorTip" class="lu-form-error-tip" role="alert">
      <span class="lu-form-error-icon" aria-hidden="true">!</span>
      <span>{{ errorTip }}</span>
    </div>

    <fieldset class="lu-form-fields" :disabled="disabled || undefined">
      <slot />
    </fieldset>

    <div v-if="showActions" class="lu-form-actions">
      <slot name="actions">
        <LuButton variant="primary" native-type="submit" :disabled="disabled">{{
          submitText
        }}</LuButton>
        <LuButton v-if="showReset" variant="default" native-type="reset" :disabled="disabled">{{
          resetText
        }}</LuButton>
      </slot>
    </div>
  </form>
</template>

<style scoped>
.lu-form {
  display: flex;
  flex-direction: column;
  gap: var(--lu-form-gap, 18px);
  width: 100%;
}

.lu-form--sm {
  --lu-form-gap: 12px;
  --lu-input-padding-x: 9px;
  --lu-button-padding-x: 12px;
  --lu-textarea-padding: 7px 10px;
  --lu-checkbox-size: 15px;
  --lu-radio-size: 15px;
  --lu-switch-width: 36px;
  --lu-switch-height: 20px;
}

.lu-form--md {
  --lu-form-gap: 16px;
  --lu-input-padding-x: 11px;
  --lu-button-padding-x: 16px;
  --lu-textarea-padding: 10px 12px;
  --lu-checkbox-size: 18px;
  --lu-radio-size: 18px;
  --lu-switch-width: 44px;
  --lu-switch-height: 24px;
}

.lu-form--lg {
  --lu-form-gap: 20px;
  --lu-input-padding-x: 14px;
  --lu-button-padding-x: 22px;
  --lu-textarea-padding: 12px 14px;
  --lu-checkbox-size: 21px;
  --lu-radio-size: 21px;
  --lu-switch-width: 52px;
  --lu-switch-height: 28px;
}

.lu-form--horizontal :deep(.lu-form-item) {
  flex-direction: row;
  align-items: flex-start;
  gap: 14px;
}

.lu-form--horizontal :deep(.lu-form-item > .lu-form-item-head) {
  flex: 0 0 var(--lu-form-item-label-width, 112px);
  width: var(--lu-form-item-label-width, 112px);
  justify-content: flex-end;
  padding-top: calc((var(--ui-component-height, 40px) - 20px) / 2);
  text-align: right;
}
</style>
