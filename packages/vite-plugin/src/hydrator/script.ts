import type { CompilePageResult, StaticDataResolver } from '@vue-static-template/core'
import { collectPageStoreHeadHydrations, type StoreHeadHydrationEntry } from './graph.js'
import type { ScannedStoreModule } from './scan.js'

export {
  collectPageStoreHeadHydrations,
  type PageStoreHeadHydrationResult,
  type StoreHeadHydrationEntry,
} from './graph.js'
export {
  isStorePackageSpecifier,
  isValidHtmlAttrName,
  scanStoreModule,
  type ScannedStoreDefinition,
  type ScannedStoreModule,
} from './scan.js'

function serializeInlineScriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/**
 * Render a compact, synchronous, XSS-safe `<head>` inline `<script>` that restores
 * persisted `htmlAttrs` onto `document.documentElement` before first paint.
 * Returns an empty array when `entries` is empty (guaranteed 0 B emitted).
 */
export function renderStoreHeadScripts(entries: readonly StoreHeadHydrationEntry[]): string[] {
  if (entries.length === 0) return []
  const payload = entries.map((entry) => [
    entry.storage === 'session' ? 1 : 0,
    entry.key,
    entry.htmlAttrs,
  ])
  const serialized = serializeInlineScriptJson(payload)
  const code =
    `(()=>{var r=document.documentElement;${serialized}.forEach(function(e){` +
    `try{var s=e[0]?sessionStorage:localStorage,raw=s.getItem(e[1]);if(!raw)return;` +
    `var d=JSON.parse(raw);if(!d||typeof d!=="object"||Array.isArray(d))return;` +
    `for(var i=0;i<e[2].length;i++){var p=e[2][i],k=p[0];` +
    `if(!Object.prototype.hasOwnProperty.call(d,k))continue;` +
    `var v=d[k];if(v===null||v===undefined||v===false)r.removeAttribute(p[1]);` +
    `else r.setAttribute(p[1],String(v))}}catch(_){}})})();`
  return [`<script>${code}</script>`]
}

export function buildPageStoreHeadScripts(params: {
  result: Pick<CompilePageResult, 'scripts' | 'localModules'>
  resolveImport?: StaticDataResolver['resolveImport']
  readFile?: (filePath: string) => string
  cache?: Map<string, ScannedStoreModule>
}): { headScripts: string[]; trackedFiles: string[] } {
  const { entries, trackedFiles } = collectPageStoreHeadHydrations(params)
  return {
    headScripts: renderStoreHeadScripts(entries),
    trackedFiles,
  }
}
