import type { Expression, Node, Statement } from 'oxc-parser'
import { DISALLOWED_STATIC_MEMBER_PROPS } from '../../codegen/helpers/pruning/watch.js'
import { PURE_STATIC_NS, REF_VALUE_READ_METHODS } from '../../codegen/helpers/pruning/ast.js'
import type { CompileDiagnostic } from '../../types.js'
import {
  analyzeAstScope,
  collectBindingNames,
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  offsetToLineCol,
  walkAst,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import {
  BROWSER_SIDE_EFFECT_GLOBALS,
  PURE_CALLABLE_GLOBALS,
  PURE_GLOBALS,
} from '../../utils/expr.js'
import type { AnalyzedScript } from '../analyze-script.js'
import type { ParsedSfc } from '../parse.js'

export interface NonStaticOriginCause {
  name: string
  line: number
  reason: string
  browserGlobal?: boolean
}

export interface NonStaticBindingOrigin {
  name: string
  line: number
  column?: number
  reason: string
  browserGlobal?: boolean
  rootCause?: NonStaticOriginCause
}

const PURE_CONSTRUCTORS = new Set(['Set', 'Map', 'RegExp'])

const MUTATING_METHODS = new Set(
  'set add delete clear push pop shift unshift splice sort reverse fill copyWithin'.split(' '),
)

const TOP_LEVEL_CONTROL_LABEL: Readonly<Record<string, string>> = {
  ForStatement: '`for` loop',
  ForOfStatement: '`for...of` loop',
  ForInStatement: '`for...in` loop',
  WhileStatement: '`while` loop',
  DoWhileStatement: '`do...while` loop',
  IfStatement: '`if` statement',
  SwitchStatement: '`switch` statement',
}

function getStmtLineCol(sfc: ParsedSfc, stmt: Statement): { line: number; column: number } {
  const pos = offsetToLineCol(sfc.scriptContent ?? '', stmt.start)
  return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
}

function describeNonStaticExpr(params: {
  expr: Expression
  knownStaticNames: ReadonlySet<string>
  reactiveNames: ReadonlySet<string>
  nonStaticBindings: ReadonlyMap<string, NonStaticBindingOrigin>
  localFunctions: ReadonlySet<string>
}): { reason: string; browserGlobal?: boolean; rootCause?: NonStaticOriginCause } {
  const { expr, knownStaticNames, reactiveNames, nonStaticBindings, localFunctions } = params

  let astReason: string | null = null
  walkAst(expr, (cur) => {
    if (astReason) return false
    if (cur.type === 'AssignmentExpression' || cur.type === 'UpdateExpression') {
      astReason = 'contains mutation/assignment syntax not allowed in compile-time static constants'
      return false
    }
    if (cur.type === 'AwaitExpression') {
      astReason = 'uses `await` (top-level async expressions run at runtime, not compile time)'
      return false
    }
    if (cur.type === 'ThisExpression') {
      astReason = 'references `this`'
      return false
    }
    if (cur.type === 'TryStatement' || cur.type === 'ThrowStatement') {
      astReason = 'contains `try`/`throw` control flow'
      return false
    }
    if (
      cur.type === 'NewExpression' &&
      (cur.callee.type !== 'Identifier' || !PURE_CONSTRUCTORS.has(cur.callee.name))
    ) {
      const ctor = cur.callee.type === 'Identifier' ? `new ${cur.callee.name}()` : 'new expression'
      astReason = `constructs \`${ctor}\` (not in compile-time pure constructor allowlist)`
      return false
    }
    if (cur.type === 'MemberExpression') {
      const prop =
        !cur.computed && cur.property.type === 'Identifier'
          ? cur.property.name
          : cur.computed &&
              cur.property.type === 'Literal' &&
              typeof cur.property.value === 'string'
            ? cur.property.value
            : null
      if (prop && DISALLOWED_STATIC_MEMBER_PROPS.has(prop)) {
        astReason = `accesses disallowed property \`${prop}\``
        return false
      }
    }
    if (cur.type === 'CallExpression') {
      if (cur.callee.type === 'Identifier') {
        const callee = cur.callee.name
        if (!PURE_CALLABLE_GLOBALS.has(callee) && !knownStaticNames.has(callee)) {
          if (localFunctions.has(callee)) {
            astReason = `calls local function \`${callee}()\` (functions declared in \`<script setup>\` run at client runtime; move pure build-time helpers to an imported \`.ts\` module)`
          } else {
            const origin = nonStaticBindings.get(callee)
            if (origin) {
              astReason = `calls non-static binding \`${callee}()\` (declared on line ${origin.line})`
            } else {
              astReason = `calls \`${callee}()\` which is not available in compile-time static evaluation`
            }
          }
          return false
        }
      } else if (
        cur.callee.type === 'MemberExpression' &&
        !cur.callee.computed &&
        cur.callee.property.type === 'Identifier'
      ) {
        const method = cur.callee.property.name
        const obj = cur.callee.object
        const isGlobalNs =
          obj.type === 'Identifier' && PURE_GLOBALS.has(obj.name) && !knownStaticNames.has(obj.name)
        if (isGlobalNs && !PURE_STATIC_NS[obj.name]?.has(method)) {
          astReason = `calls \`${obj.name}.${method}()\` which is not allowed in compile-time static evaluation`
          return false
        }
        if (!isGlobalNs && !REF_VALUE_READ_METHODS.has(method)) {
          astReason = `calls non-pure method \`.${method}()\` which is not allowed in compile-time static evaluation`
          return false
        }
      }
    }
    return undefined
  })

  const freeIds = collectFreeIdentifiersFromNode(expr)

  for (const id of freeIds) {
    const depOrigin = nonStaticBindings.get(id)
    if (depOrigin) {
      const rootCause = depOrigin.rootCause ?? {
        name: depOrigin.name,
        line: depOrigin.line,
        reason: depOrigin.reason,
        ...(depOrigin.browserGlobal ? { browserGlobal: true } : {}),
      }
      return {
        reason: `depends on non-static binding \`${id}\` (line ${depOrigin.line})`,
        ...(depOrigin.browserGlobal || rootCause.browserGlobal ? { browserGlobal: true } : {}),
        rootCause,
      }
    }
  }

  for (const id of freeIds) {
    if (reactiveNames.has(id)) {
      return {
        reason: `depends on reactive/mutable binding \`${id}\``,
      }
    }
    if (BROWSER_SIDE_EFFECT_GLOBALS.has(id)) {
      return {
        reason: `references runtime/browser global \`${id}\``,
        browserGlobal: true,
      }
    }
    if (localFunctions.has(id)) {
      return {
        reason: `references local function \`${id}\` declared in \`<script setup>\` (move pure build-time helpers to an imported \`.ts\` module)`,
      }
    }
  }

  if (astReason) return { reason: astReason }

  for (const id of freeIds) {
    if (!PURE_GLOBALS.has(id) && !knownStaticNames.has(id)) {
      return {
        reason: `references non-static identifier \`${id}\``,
      }
    }
  }

  return { reason: 'uses an expression that cannot be statically evaluated at compile time' }
}

function getMemberRootIdentifier(node: Node): string | null {
  let cur: Node | null | undefined = node
  while (cur && cur.type === 'MemberExpression') {
    cur = cur.object
  }
  return cur?.type === 'Identifier' ? cur.name : null
}

function findMutatedStaticNames(stmt: Statement, staticNames: ReadonlySet<string>): Set<string> {
  const mutated = new Set<string>()
  const analysis = analyzeAstScope(stmt)
  walkScopedRuntimeAst(
    stmt,
    (cur, _parent, _key, scope) => {
      const isFreeTopLevel = (name: string | null): name is string =>
        Boolean(name && staticNames.has(name) && scope.find_owner(name) === null)

      if (cur.type === 'AssignmentExpression' || cur.type === 'UpdateExpression') {
        const target = cur.type === 'AssignmentExpression' ? cur.left : cur.argument
        const root = getMemberRootIdentifier(target)
        if (isFreeTopLevel(root)) mutated.add(root)
      } else if (cur.type === 'CallExpression') {
        if (
          cur.callee.type === 'MemberExpression' &&
          !cur.callee.computed &&
          cur.callee.property.type === 'Identifier'
        ) {
          const method = cur.callee.property.name
          if (MUTATING_METHODS.has(method)) {
            const root = getMemberRootIdentifier(cur.callee.object)
            if (isFreeTopLevel(root)) mutated.add(root)
          }
          if (
            cur.callee.object.type === 'Identifier' &&
            cur.callee.object.name === 'Object' &&
            scope.find_owner('Object') === null &&
            method === 'assign' &&
            cur.arguments[0]
          ) {
            const root = getMemberRootIdentifier(cur.arguments[0])
            if (isFreeTopLevel(root)) mutated.add(root)
          }
        }
      }
      return undefined
    },
    analysis,
  )
  return mutated
}

export function recordBrowserStatementOrigin(params: {
  stmt: Statement
  sfc: ParsedSfc
  result: AnalyzedScript
  knownStaticNames: Set<string>
  localFunctions: Set<string>
}): void {
  const { stmt, sfc, result, knownStaticNames, localFunctions } = params
  const { line, column } = getStmtLineCol(sfc, stmt)

  if (stmt.type === 'FunctionDeclaration' && stmt.id) {
    localFunctions.add(stmt.id.name)
    result.nonStaticBindings.set(stmt.id.name, {
      name: stmt.id.name,
      line,
      column,
      reason:
        'local function declared in `<script setup>` (runs at client runtime; move pure build-time helpers to an imported `.ts` module)',
    })
    return
  }

  if (stmt.type === 'VariableDeclaration') {
    for (const decl of stmt.declarations) {
      const names = new Set<string>()
      collectBindingNames(decl.id, names)
      if (
        decl.id.type === 'Identifier' &&
        decl.init &&
        (decl.init.type === 'ArrowFunctionExpression' || decl.init.type === 'FunctionExpression')
      ) {
        localFunctions.add(decl.id.name)
      }
      let reason: string
      let browserGlobal = false
      let rootCause: NonStaticOriginCause | undefined
      if (stmt.kind !== 'const') {
        reason = `declared with \`${stmt.kind}\` (mutable variables run at client runtime; use \`const\` with a pure expression for compile-time static data)`
      } else if (decl.id.type !== 'Identifier') {
        reason =
          'uses destructuring declaration (compile-time static constants require a single identifier `const name = ...`)'
      } else if (
        decl.init &&
        (decl.init.type === 'ArrowFunctionExpression' || decl.init.type === 'FunctionExpression')
      ) {
        reason =
          'local function declared in `<script setup>` (runs at client runtime; move pure build-time helpers to an imported `.ts` module)'
      } else if (decl.init) {
        const described = describeNonStaticExpr({
          expr: decl.init,
          knownStaticNames,
          reactiveNames: result.reactiveVarNames,
          nonStaticBindings: result.nonStaticBindings,
          localFunctions,
        })
        reason = described.reason
        browserGlobal = Boolean(described.browserGlobal)
        rootCause = described.rootCause
      } else {
        reason = 'has no compile-time initializer'
      }
      for (const name of names) {
        result.nonStaticBindings.set(name, {
          name,
          line,
          column,
          reason,
          ...(browserGlobal ? { browserGlobal: true } : {}),
          ...(rootCause ? { rootCause } : {}),
        })
      }
    }
    return
  }

  if (result.staticConsts.length === 0) return
  const staticConstNames = new Set(result.staticConsts.map((sc) => sc.name))
  const mutated = findMutatedStaticNames(stmt, staticConstNames)
  if (mutated.size === 0) return

  const label = TOP_LEVEL_CONTROL_LABEL[stmt.type] ?? 'runtime statement'
  const demotedSet = new Set(mutated)
  const kept: typeof result.staticConsts = []
  for (const sc of result.staticConsts) {
    const refs = extractFreeIdentifiers(sc.initExpr)
    const dependsOnDemoted = [...refs].some((id) => demotedSet.has(id))
    if (demotedSet.has(sc.name) || dependsOnDemoted) {
      demotedSet.add(sc.name)
      knownStaticNames.delete(sc.name)
      result.browserStatementIndices.add(sc.statementIndex)
      const rootName = [...mutated][0]!
      const directReason = `mutated by a top-level ${label} on line ${line} (top-level loops and imperative mutations run at client runtime, not compile time)`
      const scStmt = sfc.scriptAst?.body[sc.statementIndex]
      const scLoc = scStmt ? getStmtLineCol(sfc, scStmt) : { line, column }
      result.nonStaticBindings.set(sc.name, {
        name: sc.name,
        line: mutated.has(sc.name) ? line : scLoc.line,
        column: mutated.has(sc.name) ? column : scLoc.column,
        reason: mutated.has(sc.name)
          ? directReason
          : `depends on \`${rootName}\`, which ${directReason}`,
        ...(mutated.has(sc.name)
          ? {}
          : { rootCause: { name: rootName, line, reason: directReason } }),
      })
    } else {
      kept.push(sc)
    }
  }
  result.staticConsts = kept
}

const NOT_DEFINED_RE = /\b([A-Za-z_$][\w$]*) is not defined\b/

export function enrichStaticEvalDiagnostic(
  diag: CompileDiagnostic,
  analyzed: AnalyzedScript,
): CompileDiagnostic {
  if (diag.code !== 'STATIC_EVAL_ERROR' || analyzed.nonStaticBindings.size === 0) {
    return diag
  }
  const match = NOT_DEFINED_RE.exec(diag.message)
  if (!match?.[1]) return diag
  const missingName = match[1]
  const origin = analyzed.nonStaticBindings.get(missingName)
  if (!origin) return diag

  const detail = origin.rootCause
    ? `\`${origin.name}\` (line ${origin.line}) exited compile-time static evaluation because of \`${origin.rootCause.name}\` on line ${origin.rootCause.line}: ${origin.rootCause.reason}.`
    : `\`${origin.name}\` (line ${origin.line}) exited compile-time static evaluation: ${origin.reason}.`

  const isBrowserDemoted = Boolean(origin.browserGlobal || origin.rootCause?.browserGlobal)
  const targetName = origin.rootCause?.name ?? origin.name
  const hint = isBrowserDemoted
    ? `${detail} Browser-only values cannot be read during build-time HTML generation. Declare a reactive placeholder with \`const ${targetName} = ref('default')\` and assign \`${targetName}.value = ...\` at the top level of \`<script setup>\`, or wrap the browser read in a \`useXxx()\` composable.`
    : `${detail} Rewrite the source expression using pure compile-time operations, or move build-time data preparation into an imported \`.ts\` module.`

  return {
    ...diag,
    message: `${diag.message} — ${detail}`,
    hint,
  }
}
