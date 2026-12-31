import type { Node } from 'oxc-parser'
import { VueStaticCompileError, type CompileDiagnostic } from '../types.js'
import { getStringLiteralValue, offsetToLineCol, unwrapTsExpr, walkAst } from '../utils/ast.js'
import { analyzeAstScope, walkScopedRuntimeAst } from '../utils/ast.js'
import {
  HYDRATE_STRATEGY_NAMES,
  parseAsyncComponentStatement,
  type AsyncCallTracker,
} from './async-component/index.js'
import type { ParsedSfc } from './parse.js'
import { validateDefinePageMetaCall } from './page-meta/validate.js'
import {
  EXTRA_BANNED_VUE_APIS,
  collectUserBoundCalls,
  validateComputedAndTemplateRefCall,
  validateDefinePropsBinding,
  validateEarlyImportDeclaration,
  validateEmitUsageInScript,
} from './macro-decl/early-checks.js'
import { isEmitEventDeclared } from './macro-decl/emit-events.js'
import { validateDefineModelStatements } from './macro-decl/define-model.js'
import {
  isValidUsePagePattern,
  validateHrefLocaleUsageInScript,
} from './macro-decl/page-href-checks.js'

const SINGLE_DECLARATOR_MACROS = new Set([
  'ref',
  'shallowRef',
  'computed',
  'useId',
  'usePage',
  'useTemplateRef',
  'defineProps',
  'defineEmits',
  'defineSlots',
  'defineModel',
  'definePageMeta',
  'defineAsyncComponent',
])

const BANNED_LIFECYCLES = new Set([
  'onMounted',
  'onBeforeMount',
  'onUpdated',
  'onBeforeUpdate',
  'onUnmounted',
  'onBeforeUnmount',
  'onActivated',
  'onDeactivated',
  'onErrorCaptured',
  'onRenderTracked',
  'onRenderTriggered',
  'onServerPrefetch',
])

const BANNED_REACTIVITY_APIS: Record<string, string> = {
  reactive: 'Unsupported `reactive()`. Use explicit `ref()` for lightweight reactive state.',
  shallowReactive: 'Unsupported `shallowReactive()`. Use `ref()` or `shallowRef()` instead.',
  readonly: 'Unsupported `readonly()`. Declare static values with `const` instead.',
  shallowReadonly: 'Unsupported `shallowReadonly()`. Declare static values with `const` instead.',
  toRefs: 'Unsupported `toRefs()`. Use `ref()` or Vue 3.5 `defineProps` destructuring instead.',
  toRef: 'Unsupported `toRef()`. Use `ref()` or Vue 3.5 `defineProps` destructuring instead.',
  watchPostEffect: 'Unsupported `watchPostEffect()`. Use `watchEffect()` or `watch()` instead.',
  watchSyncEffect: 'Unsupported `watchSyncEffect()`. Use `watchEffect()` or `watch()` instead.',
  provide: 'Unsupported `provide()`. Pass data explicitly through component props.',
  inject: 'Unsupported `inject()`. Receive data explicitly through component props.',
  defineComponent: 'Unsupported `defineComponent()`. Use `<script setup lang="ts">` directly.',
  defineOptions:
    'Unsupported `defineOptions()`. Use `definePageMeta()` for page metadata or standard attributes instead.',
  defineExpose:
    'Unsupported `defineExpose()`. Communicate via props and `defineEmits()`, or use `useTemplateRef()` for DOM access.',
  ...EXTRA_BANNED_VUE_APIS,
}

export function validateScript(
  sfc: ParsedSfc,
  onDiagnostic?: (diag: CompileDiagnostic) => void,
): void {
  if (!sfc.scriptAst || sfc.scriptContent === null) {
    return
  }

  const file = sfc.filePath
  const source = sfc.scriptContent
  const offset = sfc.scriptLineOffset

  const raise = (code: string, message: string, node: Node): void => {
    const startOffset = 'start' in node && typeof node.start === 'number' ? node.start : 0
    const pos = offsetToLineCol(source, startOffset)
    const err = new VueStaticCompileError(
      {
        code,
        message,
        file,
        line: offset + pos.line,
        column: pos.column,
      },
      sfc.source,
    )
    if (onDiagnostic) {
      onDiagnostic({ ...err.diagnostic, severity: 'error' })
      return
    }
    throw err
  }

  const validUsePageCalls = new Set<Node>()
  const asyncTracker: AsyncCallTracker = { asyncCalls: new Set(), hydrateCalls: new Set() }
  let emitVarName: string | null = null
  for (const stmt of sfc.scriptAst.body) {
    parseAsyncComponentStatement(stmt, raise, asyncTracker)
    if (
      stmt.type === 'VariableDeclaration' &&
      stmt.kind === 'const' &&
      stmt.declarations.length === 1
    ) {
      const decl = stmt.declarations[0]!
      const init = unwrapTsExpr(decl.init)
      validateDefinePropsBinding(decl, raise)
      if (
        decl.id.type === 'Identifier' &&
        init?.type === 'CallExpression' &&
        init.callee.type === 'Identifier' &&
        init.callee.name === 'defineEmits'
      ) {
        emitVarName = decl.id.name
      }
      if (
        isValidUsePagePattern(decl.id) &&
        init?.type === 'CallExpression' &&
        init.callee.type === 'Identifier' &&
        init.callee.name === 'usePage' &&
        init.arguments.length === 0
      ) {
        validUsePageCalls.add(init)
      }
    }
    if (stmt.type === 'VariableDeclaration' && stmt.declarations.length > 1) {
      for (const decl of stmt.declarations) {
        validateDefinePropsBinding(decl, raise)
        const init = unwrapTsExpr(decl.init)
        if (
          init?.type === 'CallExpression' &&
          init.callee.type === 'Identifier' &&
          SINGLE_DECLARATOR_MACROS.has(init.callee.name)
        ) {
          if (init.callee.name === 'defineAsyncComponent') asyncTracker.asyncCalls.add(init)
          raise(
            'NO_MULTI_DECLARATOR_MACRO',
            `Cannot combine \`${init.callee.name}()\` with multiple declarators in a single \`${stmt.kind}\` statement. Split each declaration into its own statement (e.g. \`const a = ref(0); const b = ref(1);\`).`,
            decl,
          )
        }
      }
    }

    if (stmt.type === 'ExportDefaultDeclaration') {
      raise(
        'NO_OPTIONS_API',
        'Options API (`export default { ... }`) is not supported. Write top-level setup statements directly, e.g. `const { title } = defineProps<{ title: string }>()` and `const count = ref(0)`.',
        stmt,
      )
    }

    walkAst(stmt, (node) => {
      if (
        node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression'
      ) {
        return false
      }
      if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await)) {
        raise(
          'NO_TOP_LEVEL_AWAIT',
          'Top-level `await` in `<script setup lang="ts">` is not supported because SFC scripts do not execute asynchronously at build time. Move async loading (such as `fetch` or `shiki`) into a `.ts` static data module or `[param].paths.ts` and pass the result via props.',
          node,
        )
      }
      return undefined
    })

    if (stmt.type === 'ImportDeclaration' && stmt.importKind !== 'type') {
      const sourcePkg = stmt.source.value
      if (sourcePkg === 'vue') {
        const hasRuntimeSpecifier =
          stmt.specifiers.length === 0 ||
          stmt.specifiers.some(
            (spec) => spec.type !== 'ImportSpecifier' || spec.importKind !== 'type',
          )
        if (hasRuntimeSpecifier) {
          const runtimeNames = stmt.specifiers
            .filter((spec) => spec.type !== 'ImportSpecifier' || spec.importKind !== 'type')
            .map((spec) => `\`${spec.local.name}\``)
          const label = runtimeNames.length > 0 ? ` (${runtimeNames.join(', ')})` : ''
          raise(
            'UNSUPPORTED_VUE_IMPORT',
            `Importing runtime bindings${label} from \`'vue'\` is not supported in \`.vue\` files.`,
            stmt,
          )
        }
      } else {
        validateEarlyImportDeclaration(stmt, raise)
      }
    }
  }

  const isBannedCallName = (name: string): boolean =>
    BANNED_LIFECYCLES.has(name) || Object.hasOwn(BANNED_REACTIVITY_APIS, name)
  const userBoundCalls = collectUserBoundCalls(sfc.scriptAst, isBannedCallName)
  validateDefineModelStatements(sfc.scriptAst, source, raise)

  walkAst(sfc.scriptAst, (node) => {
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      raise('NO_JSX', 'JSX/TSX is not supported. Write markup inside `<template>`.', node)
      return false
    }

    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
      const name = node.callee.name

      if (name === 'withDefaults') {
        raise(
          'NO_WITH_DEFAULTS',
          "Unsupported `withDefaults()`. Use Vue 3.5 destructuring defaults instead: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
          node,
        )
      }

      if (name === 'defineProps') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_PROPS',
            "Runtime `defineProps([...])` / `defineProps({...})` is not supported. Use type-based destructuring: `const { title = 'Default' } = defineProps<{ title?: string }>()`.",
            node,
          )
        }
      }

      if (name === 'defineEmits') {
        if (node.arguments.length > 0 || !node.typeArguments) {
          raise(
            'INVALID_DEFINE_EMITS',
            'Runtime `defineEmits([...])` / `defineEmits({...})` is not supported. Use type-based syntax: `const emit = defineEmits<{ change: [value: number] }>()`',
            node,
          )
        }
      }

      if (name === 'computed' || name === 'useTemplateRef') {
        validateComputedAndTemplateRefCall(name, node, raise)
      }

      if (name === 'definePageMeta') {
        validateDefinePageMetaCall(node, raise, file)
      }

      if (name === 'usePage' && !validUsePageCalls.has(node)) {
        raise(
          'INVALID_USE_PAGE',
          '`usePage()` takes no arguments and must be declared as a top-level `const` binding (`const page = usePage()` or single-level destructuring `const { locale } = usePage()`).',
          node,
        )
      }

      if (name === 'defineAsyncComponent' && !asyncTracker.asyncCalls.has(node)) {
        raise(
          'INVALID_ASYNC_COMPONENT',
          "`defineAsyncComponent()` must be declared as a top-level `const` binding (e.g. `const Comments = defineAsyncComponent({ loader: () => import('./Comments.vue'), hydrate: hydrateOnVisible() })`).",
          node,
        )
      }

      if (HYDRATE_STRATEGY_NAMES.has(name) && !asyncTracker.hydrateCalls.has(node)) {
        raise(
          'INVALID_ASYNC_COMPONENT',
          `\`${name}()\` can only be used as the \`hydrate\` option inside \`defineAsyncComponent({ loader, hydrate })\`.`,
          node,
        )
      }

      if (name === 'watch' || name === 'watchEffect') {
        const optsArg = name === 'watch' ? node.arguments[2] : node.arguments[1]
        if (optsArg?.type === 'ObjectExpression') {
          for (const prop of optsArg.properties) {
            if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') continue
            const key =
              prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
            if (key === 'flush' && getStringLiteralValue(prop.value) === 'pre') {
              raise(
                'UNSUPPORTED_WATCH_FLUSH',
                "`flush: 'pre'` is not supported because DOM updates run synchronously. Omit `flush` (defaults to `'post'` microtask batching after DOM updates) or use `flush: 'sync'`.",
                prop,
              )
            }
          }
        }
      }

      if (userBoundCalls.has(node)) return undefined

      if (BANNED_LIFECYCLES.has(name)) {
        raise(
          'NO_LIFECYCLE_HOOK',
          `Lifecycle hook \`${name}()\` is not supported. Place browser initialization logic directly at the top level of \`<script setup lang="ts">\`.`,
          node,
        )
      }

      if (Object.hasOwn(BANNED_REACTIVITY_APIS, name)) {
        raise('BANNED_VUE_API', BANNED_REACTIVITY_APIS[name]!, node)
      }
    }
  })

  if (source.includes('href')) {
    validateHrefLocaleUsageInScript(sfc.scriptAst, raise)
  }

  if (emitVarName) {
    const scopeAnalysis = analyzeAstScope(sfc.scriptAst)
    const rootScope = scopeAnalysis.rootScope
    const targetEmit = emitVarName
    for (const stmt of sfc.scriptAst.body) {
      if (stmt.type === 'ImportDeclaration') continue
      walkScopedRuntimeAst(
        stmt,
        (node, parent, key, scope) => {
          const owner = scope.find_owner(targetEmit)
          const shadowed = owner !== null && owner !== rootScope
          validateEmitUsageInScript(node, parent, key, targetEmit, shadowed, raise, (evt) =>
            isEmitEventDeclared(sfc, evt),
          )
          return undefined
        },
        scopeAnalysis,
      )
    }
  }
}
