import type { ImportDeclaration } from 'oxc-parser'
import type { PageMeta } from './types.js'

export interface Ref<T = unknown> {
  value: T
}

export interface ComputedRef<T = unknown> {
  readonly value: T
}

type DomElement = typeof globalThis extends { Element: { prototype: infer E } } ? E : unknown
type DomHtmlElement = typeof globalThis extends { HTMLElement: { prototype: infer E } }
  ? E
  : unknown

export interface TemplateRef<T extends DomElement | null = DomElement | null> {
  readonly value: T
}

export const FRAMEWORK_MACRO_SOURCES: ReadonlySet<string> = new Set([
  'vite-plugin-vue-static',
  '@vue-static-template/node',
  '@vue-static-template/core',
  '@vue-static-template/core/browser',
])

export const ALLOWED_COMPILE_TIME_SYMBOLS: ReadonlySet<string> = new Set([
  'ref',
  'computed',
  'useTemplateRef',
  'useId',
  'definePageMeta',
  'defineProps',
  'defineEmits',
  'defineSlots',
])

export function getImportedSpecifierName(
  imported: { type: 'Identifier'; name: string } | { type: 'Literal'; value: string },
): string {
  return imported.type === 'Identifier' ? imported.name : imported.value
}

export function hasRuntimeImportSpecifier(stmt: ImportDeclaration): boolean {
  if (stmt.specifiers.length === 0) return true
  const isFrameworkSource = FRAMEWORK_MACRO_SOURCES.has(stmt.source.value)
  return stmt.specifiers.some((s) => {
    if (s.type !== 'ImportSpecifier') return true
    if (s.importKind === 'type') return false
    return !(
      isFrameworkSource && ALLOWED_COMPILE_TIME_SYMBOLS.has(getImportedSpecifierName(s.imported))
    )
  })
}

export function rewriteFrameworkMacroImport(
  stmt: ImportDeclaration,
  targetSource: string,
): { matched: false } | { matched: true; code: string | null } {
  const hasCompileTimeSpec =
    FRAMEWORK_MACRO_SOURCES.has(stmt.source.value) &&
    stmt.specifiers.some(
      (s) =>
        s.type === 'ImportSpecifier' &&
        s.importKind !== 'type' &&
        ALLOWED_COMPILE_TIME_SYMBOLS.has(getImportedSpecifierName(s.imported)),
    )
  if (!hasCompileTimeSpec) return { matched: false }

  const parts: string[] = []
  const namedParts: string[] = []
  for (const s of stmt.specifiers) {
    if (s.type === 'ImportDefaultSpecifier') {
      parts.push(s.local.name)
    } else if (s.type === 'ImportNamespaceSpecifier') {
      parts.push(`* as ${s.local.name}`)
    } else if (s.type === 'ImportSpecifier' && s.importKind !== 'type') {
      const importedName = getImportedSpecifierName(s.imported)
      if (ALLOWED_COMPILE_TIME_SYMBOLS.has(importedName)) continue
      const importedText =
        s.imported.type === 'Identifier' ? s.imported.name : JSON.stringify(s.imported.value)
      namedParts.push(
        importedName === s.local.name && s.imported.type === 'Identifier'
          ? importedText
          : `${importedText} as ${s.local.name}`,
      )
    }
  }
  if (namedParts.length > 0) parts.push(`{ ${namedParts.join(', ')} }`)
  return {
    matched: true,
    code: parts.length > 0 ? `import ${parts.join(', ')} from ${targetSource}` : null,
  }
}

function compileTimeOnlyError(name: string): Error {
  return new Error(
    `\`${name}()\` is a Vue Static Template compile-time primitive/macro and can only be used inside \`.vue\` \`<script setup lang="ts">\` files.`,
  )
}

export function ref<T>(value: T): Ref<T>
export function ref<T = undefined>(): Ref<T | undefined>
export function ref<T>(_value?: T): Ref<T | undefined> {
  throw compileTimeOnlyError('ref')
}

export function computed<T>(_getter: () => T): ComputedRef<T> {
  throw compileTimeOnlyError('computed')
}

export function useTemplateRef<T extends DomElement = DomHtmlElement>(
  _key: string,
): TemplateRef<T | null> {
  throw compileTimeOnlyError('useTemplateRef')
}

export function useId(): string {
  throw compileTimeOnlyError('useId')
}

export function definePageMeta(_meta: PageMeta): void {
  throw compileTimeOnlyError('definePageMeta')
}
