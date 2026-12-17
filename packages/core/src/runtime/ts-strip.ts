import { babelParse } from '@vue/compiler-sfc'
import MagicString from 'magic-string'

interface GenericAstNode {
  type: string
  start?: number | null
  end?: number | null
  [key: string]: unknown
}

function isGenericNode(value: unknown): value is GenericAstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}

function getRange(node: GenericAstNode | null | undefined): { start: number; end: number } | null {
  if (!node || typeof node.start !== 'number' || typeof node.end !== 'number') {
    return null
  }
  return { start: node.start, end: node.end }
}

function removeRange(ms: MagicString, range: { start: number; end: number } | null): void {
  if (range && range.end > range.start) {
    ms.remove(range.start, range.end)
  }
}

function findKeywordBefore(source: string, beforeIndex: number, keyword: string): number {
  let i = beforeIndex - 1
  while (i >= 0 && /\s/.test(source.charAt(i))) {
    i--
  }
  const start = i - keyword.length + 1
  if (start >= 0 && source.slice(start, i + 1) === keyword) {
    while (start > 0 && /[ \t]/.test(source.charAt(start - 1))) {
      // keep single space cleanup via caller
      break
    }
    return start
  }
  return -1
}

function stripImportDeclaration(node: GenericAstNode, source: string, ms: MagicString): void {
  const range = getRange(node)
  if (!range) return

  if (node.importKind === 'type') {
    ms.remove(range.start, range.end)
    return
  }

  const specifiers = Array.isArray(node.specifiers) ? (node.specifiers as GenericAstNode[]) : []
  if (specifiers.length === 0) {
    return
  }

  let defaultSpec: GenericAstNode | null = null
  let namespaceSpec: GenericAstNode | null = null
  const valueNamed: string[] = []
  let removedAnyTypeSpec = false

  for (const spec of specifiers) {
    if (spec.type === 'ImportDefaultSpecifier') {
      defaultSpec = spec
    } else if (spec.type === 'ImportNamespaceSpecifier') {
      namespaceSpec = spec
    } else if (spec.type === 'ImportSpecifier') {
      if (spec.importKind === 'type') {
        removedAnyTypeSpec = true
      } else {
        const specRange = getRange(spec)
        if (specRange) {
          valueNamed.push(source.slice(specRange.start, specRange.end).trim())
        }
      }
    }
  }

  if (!removedAnyTypeSpec) return

  if (!defaultSpec && !namespaceSpec && valueNamed.length === 0) {
    ms.remove(range.start, range.end)
    return
  }

  const sourceNode = isGenericNode(node.source) ? node.source : null
  const srcRange = getRange(sourceNode)
  if (!srcRange) return
  const srcLiteral = source.slice(srcRange.start, srcRange.end)

  const parts: string[] = []
  if (defaultSpec) {
    const defRange = getRange(defaultSpec)
    if (defRange) parts.push(source.slice(defRange.start, defRange.end).trim())
  }
  if (namespaceSpec) {
    const nsRange = getRange(namespaceSpec)
    if (nsRange) parts.push(source.slice(nsRange.start, nsRange.end).trim())
  }
  if (valueNamed.length > 0) {
    parts.push(`{ ${valueNamed.join(', ')} }`)
  }
  const hasSemi = source.slice(range.start, range.end).trimEnd().endsWith(';')
  ms.overwrite(
    range.start,
    range.end,
    `import ${parts.join(', ')} from ${srcLiteral}${hasSemi ? ';' : ''}`,
  )
}

function stripOptionalAndTypeAnnotation(
  node: GenericAstNode,
  source: string,
  ms: MagicString,
): void {
  const ta = isGenericNode(node.typeAnnotation) ? getRange(node.typeAnnotation) : null
  const nodeRange = getRange(node)
  if (node.optional === true && nodeRange) {
    const searchEnd = ta ? ta.start : nodeRange.end
    const qIndex = source.lastIndexOf('?', searchEnd - 1)
    if (qIndex >= nodeRange.start) {
      ms.remove(qIndex, ta ? ta.end : qIndex + 1)
      return
    }
  }
  removeRange(ms, ta)
}

function stripNode(node: GenericAstNode, source: string, ms: MagicString): void {
  const range = getRange(node)

  switch (node.type) {
    case 'TSInterfaceDeclaration':
    case 'TSTypeAliasDeclaration':
    case 'TSDeclareFunction':
    case 'TSDeclareMethod':
    case 'TSModuleDeclaration':
    case 'TSImportEqualsDeclaration':
      removeRange(ms, range)
      return

    case 'ImportDeclaration':
      stripImportDeclaration(node, source, ms)
      return

    case 'ExportNamedDeclaration':
    case 'ExportAllDeclaration':
      if (node.exportKind === 'type') {
        removeRange(ms, range)
        return
      }
      if (node.declaration && isGenericNode(node.declaration)) {
        if (
          node.declaration.type === 'TSInterfaceDeclaration' ||
          node.declaration.type === 'TSTypeAliasDeclaration' ||
          node.declaration.type === 'TSDeclareFunction'
        ) {
          removeRange(ms, range)
          return
        }
      }
      break

    case 'TSAsExpression':
    case 'TSSatisfiesExpression': {
      const ta = isGenericNode(node.typeAnnotation) ? getRange(node.typeAnnotation) : null
      if (range && ta) {
        const kw = node.type === 'TSAsExpression' ? 'as' : 'satisfies'
        const kwStart = findKeywordBefore(source, ta.start, kw)
        if (kwStart !== -1) {
          let cutStart = kwStart
          while (cutStart > range.start && /[ \t]/.test(source.charAt(cutStart - 1))) {
            cutStart--
          }
          ms.remove(cutStart, range.end)
        }
      }
      if (isGenericNode(node.expression)) {
        stripNode(node.expression, source, ms)
      }
      return
    }

    case 'TSNonNullExpression':
      if (range && source.charAt(range.end - 1) === '!') {
        ms.remove(range.end - 1, range.end)
      }
      if (isGenericNode(node.expression)) {
        stripNode(node.expression, source, ms)
      }
      return

    case 'TSTypeAssertion': {
      const ta = isGenericNode(node.typeAnnotation) ? getRange(node.typeAnnotation) : null
      if (range && ta) {
        const gtIndex = source.indexOf('>', ta.end)
        if (gtIndex !== -1) {
          ms.remove(range.start, gtIndex + 1)
        }
      }
      if (isGenericNode(node.expression)) {
        stripNode(node.expression, source, ms)
      }
      return
    }

    case 'TSInstantiationExpression':
      if (isGenericNode(node.typeParameters)) {
        removeRange(ms, getRange(node.typeParameters))
      }
      if (isGenericNode(node.expression)) {
        stripNode(node.expression, source, ms)
      }
      return

    default:
      break
  }

  if (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'MethodDefinition' ||
    node.type === 'ClassMethod' ||
    node.type === 'ObjectMethod'
  ) {
    if (isGenericNode(node.typeParameters)) removeRange(ms, getRange(node.typeParameters))
    if (isGenericNode(node.returnType)) removeRange(ms, getRange(node.returnType))
    if (Array.isArray(node.params) && node.params.length > 0) {
      const firstParam = node.params[0]
      if (
        isGenericNode(firstParam) &&
        firstParam.type === 'Identifier' &&
        firstParam.name === 'this'
      ) {
        const pRange = getRange(firstParam)
        if (pRange) {
          let end = pRange.end
          while (end < source.length && /[ \t]/.test(source.charAt(end))) end++
          if (source.charAt(end) === ',') end++
          ms.remove(pRange.start, end)
        }
      }
    }
  }

  if (
    node.type === 'CallExpression' ||
    node.type === 'NewExpression' ||
    node.type === 'TaggedTemplateExpression'
  ) {
    if (isGenericNode(node.typeParameters)) removeRange(ms, getRange(node.typeParameters))
    if (isGenericNode(node.typeArguments)) removeRange(ms, getRange(node.typeArguments))
  }

  if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
    if (isGenericNode(node.typeParameters)) removeRange(ms, getRange(node.typeParameters))
    if (isGenericNode(node.superTypeParameters)) removeRange(ms, getRange(node.superTypeParameters))
    if (Array.isArray(node.implements) && node.implements.length > 0) {
      const firstImpl = node.implements[0]
      const lastImpl = node.implements[node.implements.length - 1]
      const firstRange = isGenericNode(firstImpl) ? getRange(firstImpl) : null
      const lastRange = isGenericNode(lastImpl) ? getRange(lastImpl) : null
      if (firstRange && lastRange) {
        const kwStart = findKeywordBefore(source, firstRange.start, 'implements')
        if (kwStart !== -1) {
          ms.remove(kwStart, lastRange.end)
        }
      }
    }
  }

  if (
    node.type === 'Identifier' ||
    node.type === 'ObjectPattern' ||
    node.type === 'ArrayPattern' ||
    node.type === 'RestElement' ||
    node.type === 'PropertyDefinition'
  ) {
    stripOptionalAndTypeAnnotation(node, source, ms)
  }

  for (const [key, value] of Object.entries(node)) {
    if (
      key === 'start' ||
      key === 'end' ||
      key === 'loc' ||
      key === 'extra' ||
      key === 'typeAnnotation' ||
      key === 'typeParameters' ||
      key === 'typeArguments' ||
      key === 'superTypeParameters' ||
      key === 'returnType' ||
      key === 'implements'
    ) {
      continue
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isGenericNode(item)) stripNode(item, source, ms)
      }
    } else if (isGenericNode(value)) {
      stripNode(value, source, ms)
    }
  }
}

export function stripTypeScriptBrowser(code: string): string {
  const trimmed = code.trim()
  if (!trimmed) return ''

  let ast: { program: GenericAstNode }
  try {
    ast = babelParse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'estree'],
    }) as unknown as { program: GenericAstNode }
  } catch {
    return trimmed
  }

  const ms = new MagicString(code)
  stripNode(ast.program, code, ms)
  return ms
    .toString()
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
