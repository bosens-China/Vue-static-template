import { DOM_RUNTIME_PACKAGE } from '../../../macros.js'
import { buildClassHelperCode, buildStyleHelperCode } from '../../dom-helpers.js'

const CLASS_HELPER_DECL_RE = /^function (__toClass\d*)\(val\) \{/m
const STYLE_HELPER_DECL_RE = /^function (__toStyle\d*)\(val\) \{/m

interface MatchedHelper {
  fnName: string
  snippet: string
}

function matchExactHelper(
  code: string,
  declRe: RegExp,
  buildCode: (fnName: string) => string,
): MatchedHelper | null {
  const match = declRe.exec(code)
  if (!match?.[1]) return null
  const fnName = match[1]
  const snippet = buildCode(fnName)
  return code.includes(snippet) ? { fnName, snippet } : null
}

function removeHelperSnippet(code: string, snippet: string): string {
  const idx = code.indexOf(snippet)
  if (idx < 0) return code
  const before = code.slice(0, idx).replace(/\n+$/, '')
  const after = code.slice(idx + snippet.length).replace(/^\n+/, '')
  if (!before) return after
  if (!after) return before
  return `${before}\n\n${after}`
}

/**
 * When 2 or more emitted JS modules inline the compiler's `__toClass` or `__toStyle` helper,
 * hoist those shared helpers into `@vue-static-template/core/dom` (`assets/js/vendor/dom-*.js`)
 * so multi-component sites avoid duplicating identical helper definitions.
 * Returns `true` if any helper was extracted.
 */
export function extractSharedDomHelperImports(rawScripts: Map<string, string>): boolean {
  const classMatches = new Map<string, MatchedHelper>()
  const styleMatches = new Map<string, MatchedHelper>()

  for (const [fileName, code] of rawScripts) {
    const cls = matchExactHelper(code, CLASS_HELPER_DECL_RE, buildClassHelperCode)
    if (cls) classMatches.set(fileName, cls)
    const sty = matchExactHelper(code, STYLE_HELPER_DECL_RE, buildStyleHelperCode)
    if (sty) styleMatches.set(fileName, sty)
  }

  const extractClass = classMatches.size >= 2
  const extractStyle = styleMatches.size >= 2
  if (!extractClass && !extractStyle) return false

  const touchedFiles = new Set<string>([
    ...(extractClass ? classMatches.keys() : []),
    ...(extractStyle ? styleMatches.keys() : []),
  ])

  for (const fileName of touchedFiles) {
    let code = rawScripts.get(fileName)
    if (!code) continue
    const specs: string[] = []
    if (extractClass) {
      const hit = classMatches.get(fileName)
      if (hit) {
        code = removeHelperSnippet(code, hit.snippet)
        specs.push(hit.fnName === 'toClass' ? 'toClass' : `toClass as ${hit.fnName}`)
      }
    }
    if (extractStyle) {
      const hit = styleMatches.get(fileName)
      if (hit) {
        code = removeHelperSnippet(code, hit.snippet)
        specs.push(hit.fnName === 'toStyle' ? 'toStyle' : `toStyle as ${hit.fnName}`)
      }
    }
    if (specs.length === 0) continue
    const importLine = `import { ${specs.join(', ')} } from '${DOM_RUNTIME_PACKAGE}'`
    rawScripts.set(fileName, `${importLine}\n${code}`)
  }

  return true
}
