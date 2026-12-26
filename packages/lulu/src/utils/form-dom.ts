import type { FieldValidationRule, FormFieldValue } from './validate.js'

export type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

export const FORM_CONTROL_SELECTOR =
  'input[name]:not(:disabled), textarea[name]:not(:disabled), select[name]:not(:disabled)'

const LEGACY_ERROR_HOST_SELECTOR =
  '.lu-field, .lu-textarea-field, .lu-select-field, .lu-switch-field, .lu-checkbox-group, .lu-radio-group'

export function isFormControl(el: EventTarget | null): el is FormControl {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  )
}

export function listFormControls(form: HTMLFormElement): FormControl[] {
  return Array.from(form.querySelectorAll<FormControl>(FORM_CONTROL_SELECTOR))
}

export function collectFormValues(form: HTMLFormElement): Record<string, FormFieldValue> {
  const values: Record<string, FormFieldValue> = {}
  const checkboxCountByName = new Map<string, number>()
  const controls = listFormControls(form)

  for (const el of controls) {
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      checkboxCountByName.set(el.name, (checkboxCountByName.get(el.name) ?? 0) + 1)
    }
  }

  for (const el of controls) {
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      const isGroup =
        (checkboxCountByName.get(el.name) ?? 1) > 1 || Boolean(el.closest('.lu-checkbox-group'))
      if (isGroup) {
        const list = Array.isArray(values[el.name]) ? [...(values[el.name] as string[])] : []
        if (el.checked) {
          list.push(el.value)
        }
        values[el.name] = list
      } else {
        values[el.name] = el.checked
      }
    } else if (el instanceof HTMLInputElement && el.type === 'radio') {
      if (el.checked) {
        values[el.name] = el.value
      } else if (!(el.name in values)) {
        values[el.name] = ''
      }
    } else if (
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLInputElement && el.type === 'password')
    ) {
      values[el.name] = el.value
    } else {
      values[el.name] = el.value.trim()
    }
  }
  return values
}

/** Human label for a control: `LuFormItem` label > group label > `aria-label`/name. */
export function resolveFieldLabel(control: FormControl): string {
  const item = control.closest<HTMLElement>('.lu-form-item')
  const group = control.closest<HTMLElement>('.lu-checkbox-group, .lu-radio-group')
  return (
    item?.dataset.luLabel ||
    group?.dataset.luLabel ||
    control.dataset.luLabel ||
    control.name ||
    '当前项'
  )
}

/** HTML5 constraint attributes (+ legacy `data-lu-*`) fallback for fields without explicit `:rules`. */
export function buildNativeRule(control: FormControl): FieldValidationRule {
  const luType = control.dataset.luType as FieldValidationRule['type'] | undefined
  const inferredType =
    luType ||
    (control instanceof HTMLInputElement &&
    (control.type === 'email' || control.type === 'url' || control.type === 'number')
      ? control.type
      : undefined)
  const minLen = control.getAttribute('minlength')
  const maxLen = control.getAttribute('maxlength')
  const min = control.getAttribute('min')
  const max = control.getAttribute('max')
  const groupHost = control.closest<HTMLElement>(
    '[data-lu-min-checked], [data-lu-required], .lu-checkbox-group, .lu-radio-group',
  )
  const itemRequired = control.closest('.lu-form-item')?.hasAttribute('data-lu-required') ?? false
  const minChecked = groupHost?.dataset.luMinChecked

  return {
    name: control.name,
    label: resolveFieldLabel(control),
    required:
      control.required || itemRequired || Boolean(groupHost?.hasAttribute('data-lu-required')),
    minLength: minLen ? Number(minLen) : undefined,
    maxLength: maxLen ? Number(maxLen) : undefined,
    type: inferredType,
    min: min ? Number(min) : undefined,
    max: max ? Number(max) : undefined,
    pattern: control.getAttribute('pattern') || undefined,
    patternMessage: control.dataset.luPatternMsg || undefined,
    matchField: control.dataset.luMatch || undefined,
    matchMessage: control.dataset.luMatchMsg || undefined,
    minChecked: minChecked ? Number(minChecked) : undefined,
    preserveWhitespace:
      control instanceof HTMLTextAreaElement ||
      (control instanceof HTMLInputElement && control.type === 'password'),
  }
}

function findErrorNode(host: HTMLElement, name: string): HTMLElement | undefined {
  return Array.from(host.children).find(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      el.classList.contains('lu-form-inline-err') &&
      el.dataset.luErrFor === name,
  )
}

function collectAriaTargets(form: HTMLFormElement, control: FormControl): HTMLElement[] {
  const isGroupInput =
    control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')
  const targets: HTMLElement[] =
    isGroupInput && control.name
      ? Array.from(form.querySelectorAll<HTMLInputElement>(`input[type="${control.type}"]`)).filter(
          (el) => el.name === control.name,
        )
      : [control]
  const switchBtn = control.classList.contains('lu-switch-native')
    ? control.closest('.lu-switch-wrap')?.querySelector<HTMLElement>('[role="switch"]')
    : null
  if (switchBtn) {
    targets.push(switchBtn)
  }
  return targets
}

/**
 * Mount (or clear) the single inline error for a control. Fields wrapped in `LuFormItem`
 * (`[data-lu-field]` / `.lu-form-item`) get `data-lu-invalid="true"` plus one message inside
 * `.lu-form-item-control` (CSS hides the static hint/error there so two messages never show).
 */
export function renderFieldError(form: HTMLFormElement, control: FormControl, message: string) {
  const item = control.closest<HTMLElement>('.lu-form-item')
  const host =
    (item?.querySelector<HTMLElement>(':scope > .lu-form-item-control') ?? item) ||
    control.closest<HTMLElement>(LEGACY_ERROR_HOST_SELECTOR) ||
    control.parentElement
  if (!host) {
    return
  }

  for (const target of collectAriaTargets(form, control)) {
    if (message) {
      target.setAttribute('aria-invalid', 'true')
    } else {
      target.removeAttribute('aria-invalid')
    }
  }

  let msgEl = findErrorNode(host, control.name)
  if (!message) {
    msgEl?.remove()
    if (item && !host.querySelector(':scope > .lu-form-inline-err')) {
      item.removeAttribute('data-lu-invalid')
    }
    return
  }
  if (!msgEl) {
    msgEl = document.createElement('p')
    msgEl.className = 'lu-form-inline-err'
    msgEl.dataset.luErrFor = control.name
    msgEl.setAttribute('role', 'alert')
    host.appendChild(msgEl)
  }
  msgEl.textContent = message
  item?.setAttribute('data-lu-invalid', 'true')
}

export function clearFormErrors(form: HTMLFormElement) {
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'))
  form.querySelectorAll('.lu-form-inline-err').forEach((el) => el.remove())
  form.querySelectorAll('[data-lu-invalid]').forEach((el) => el.removeAttribute('data-lu-invalid'))
}

export function findControlByName(form: HTMLFormElement, name: string): FormControl | null {
  return listFormControls(form).find((el) => el.name === name) ?? null
}
