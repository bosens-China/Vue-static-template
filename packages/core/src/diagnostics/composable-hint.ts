const LEADING_VERB_RE = /^(?:create|make|build|init|get|new)(?=[A-Z])/

/** Suggest a `useXxx` name for a helper, e.g. `createCounter` -> `useCounter`, `counter` -> `useCounter`. */
export function suggestComposableName(name: string): string {
  if (/^use[A-Z]/.test(name)) return name
  const stripped = name.replace(LEADING_VERB_RE, '')
  const base = stripped.charAt(0).toUpperCase() + stripped.slice(1)
  return `use${base}`
}

/**
 * Short, plain-language sentence appended to the diagnostic `message`.
 * Keeps the literal `useXxx` (`/^use[A-Z]/`) convention so AI assistants and humans can match it.
 */
export function composableNamingMessage(fnName?: string): string {
  const subject = fnName ? `\`${fnName}\`` : 'the function'
  const example = fnName
    ? `\`${fnName}\` -> \`${suggestComposableName(fnName)}\``
    : '`createCounter` -> `useCounter`'
  return ` This looks like a browser composable that returns reactive state. Rename ${subject} to \`useXxx\` (\`/^use[A-Z]/\`), e.g. ${example}.`
}

/**
 * Structured `hint` explaining *why* the rename is needed: `useXxx` is the only signal the compiler
 * has to keep a reactive helper in the browser bundle and track its `ref`/`computed` state across modules.
 */
export function composableNamingHint(fnName?: string): string {
  const example = fnName
    ? `rename \`${fnName}\` to \`${suggestComposableName(fnName)}\``
    : 'rename `createCounter` to `useCounter`'
  return (
    `A function that returns reactive state (\`ref\`/\`computed\`) must be named \`useXxx\` (\`/^use[A-Z]/\`): ${example}. ` +
    'The compiler runs every other imported helper once at build time, where a live `ref` cannot be written into the HTML. ' +
    'A `use`-prefixed name tells it to keep the helper in the browser bundle and track its reactive dependencies across modules, with no hidden runtime magic.'
  )
}
