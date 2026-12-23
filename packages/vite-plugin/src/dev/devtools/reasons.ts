import { inspectSfcReactivity, type ReactivityReport } from '@vue-static-template/core'
import { viteCompilerRuntime } from '../runtime.js'
import type { ErasedBinding, ReactivityReason } from './types.js'

/** Reason codes the compiler emits when it cannot point at a concrete syntactic trigger. */
const INFERRED_CODES = new Set(['UNSAFE_REF_USAGE'])

/**
 * Concise, non-intrusive optimization suggestions keyed by `inspectSfcReactivity()` reason codes.
 * Suggestions are purely informational and match actual compiler erasure rules (e.g. `shallowRef`
 * avoids deep Proxy wrapping, though it still uses the shared reactivity runtime).
 */
export function hintForReason(code: string, symbol?: string): string | undefined {
  switch (code) {
    case 'NON_PRIMITIVE_REF':
      return '建议：若该对象/数组仅做整体替换，可考虑 shallowRef() 避免深层 Proxy 开销；若仅含少量基本字段，拆分为独立标量 ref 可尝试回到 0 B 运行时。'
    case 'SHALLOW_REF':
      return '建议：shallowRef() 已避免深层 Proxy 开销，但本身仍需共享响应式运行时；若只需保存单个基本值，可改用 ref() 尝试编译期擦除。'
    case 'REACTIVITY_API':
      if (symbol === 'watch' || symbol === 'watchEffect') {
        return '建议：若只是在用户操作后执行副作用，可将逻辑直接放入 @event 处理函数，避免引入共享运行时。'
      }
      if (symbol === 'onWatcherCleanup') {
        return '建议：onWatcherCleanup() 用于在侦听器重跑或卸载时清理副作用，需配合共享运行时使用；若仅是事件触发后的单次操作，可直接在 @event 处理函数中清理。'
      }
      if (symbol === 'effect' || symbol === 'nextTick') {
        return '建议：若只需同步更新 DOM，可优先使用模板绑定或事件处理函数，减少对运行时调度的依赖。'
      }
      if (symbol === 'isRef' || symbol === 'unref' || symbol === 'toValue') {
        return '建议：仅在确实需要运行时判断或解包 ref 时使用该工具函数；普通局部标量可直接读写 .value。'
      }
      return '建议：该响应式 API 依赖共享运行时；若仅需局部标量交互，可改用 ref()、computed() 和模板事件绑定。'
    case 'DEFINE_MODEL':
      return '建议：defineModel() 需要双向同步父子响应式状态，会启用共享运行时；若只需单向传值和事件回调，可改用 defineProps() 和 defineEmits()。'
    case 'EXTERNAL_COMPOSABLE':
      return '建议：外部 useXxx 组合式函数会默认启用共享运行时；若仅返回静态配置或纯工具函数，可避免使用 useXxx 命名。'
    case 'REF_ESCAPE':
      return '建议：直接传递 ref 对象（未读 .value）会阻止编译期擦除；若只需当前值，可改为传递 xxx.value。'
    case 'IMPURE_COMPUTED':
      return '建议：computed 依赖外部或可变状态时会回退到运行时；若只依赖局部标量 ref 或静态常量，可改写为纯表达式。'
    case 'NESTED_REACTIVE_CALL':
      return '建议：顶层声明的标量 ref()/computed() 才可能被编译期擦除；请尽量将响应式声明放在 <script setup> 顶层。'
    case 'REACTIVE_PROPS':
      return '建议：该组件接收了父级的响应式 props；若只需展示固定值，可由父级传入静态常量。'
    case 'UNSAFE_REF_USAGE':
      return '建议：检查模板读取、集合返回值或写入位置是否涉及非标量/动态引用；简化为直接读写标量 .value 可提高擦除机会。'
    default:
      return undefined
  }
}

export interface ReactivityAnalysis {
  mode: ReactivityReport['mode'] | null
  reasons: ReactivityReason[]
  erasedBindings: ErasedBinding[]
}

/**
 * Explains a component's reactivity tier by delegating to the AST-based
 * `inspectSfcReactivity()` from `@vue-static-template/core` (single source of truth shared with
 * `vue-static check` and the programmatic API), then maps the report into the devtools shape.
 */
export function analyzeReactivityReasons(source: string, filename: string): ReactivityAnalysis {
  let report: ReactivityReport
  try {
    report = inspectSfcReactivity(source, { filename, runtime: viteCompilerRuntime })
  } catch {
    return { mode: null, reasons: [], erasedBindings: [] }
  }
  const reasons = report.reasons.map((r): ReactivityReason => {
    const hint = hintForReason(r.code, r.identifier)
    return {
      code: r.code,
      message: r.message,
      ...(r.identifier !== undefined ? { symbol: r.identifier } : {}),
      ...(r.line !== undefined ? { line: r.line } : {}),
      ...(r.column !== undefined ? { column: r.column } : {}),
      ...(r.line === undefined && INFERRED_CODES.has(r.code) ? { inferred: true } : {}),
      ...(hint !== undefined ? { hint } : {}),
    }
  })
  const erasedBindings = (report.erasedBindings ?? []).flatMap((b): ErasedBinding[] =>
    b.line === undefined ? [] : [{ symbol: b.identifier, kind: b.kind, line: b.line }],
  )
  return { mode: report.mode, reasons, erasedBindings }
}
