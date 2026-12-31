import { basicSetup } from 'codemirror'
import { indentWithTab } from '@codemirror/commands'
import { css } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import { vue } from '@codemirror/lang-vue'
import { indentUnit } from '@codemirror/language'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, keymap, lineNumbers } from '@codemirror/view'
import domRuntimeRaw from '@vue-static-template/core/dom?raw'
import reactivityRuntimeRaw from '@vue-static-template/core/reactivity?raw'
import type { PlaygroundPresetId } from './presets.js'
import { PREVIEW_BASE_CSS, PREVIEW_THEME_SYNC_SCRIPT } from './preview-shell.js'
import {
  baseEditorTheme,
  darkTheme,
  lightTheme,
  readOnlyViewerTheme,
} from './themes/editor-theme.js'
export {
  buildDistFilesFromSfc,
  formatDistSummary,
  renderDistTree,
  type DistOutputFile,
} from './dist-tree.js'

const SCRIPT_CLOSE = '<' + '/script>'
const REACTIVITY_DATA_URI =
  'data:text/javascript;charset=utf-8,' +
  encodeURIComponent(reactivityRuntimeRaw).replace(/'/g, '%27')
const DOM_DATA_URI =
  'data:text/javascript;charset=utf-8,' + encodeURIComponent(domRuntimeRaw).replace(/'/g, '%27')
const REACTIVITY_IMPORT_RE =
  /(\b(?:from|import)\s*\(?\s*)(['"])\.\.\/vendor\/@vue-static-template\/core\/reactivity\.js\2/g
const DOM_IMPORT_RE =
  /(\b(?:from|import)\s*\(?\s*)(['"])\.\.\/vendor\/@vue-static-template\/core\/dom\.js\2/g

function escapeCloseTag(code: string, tag: string): string {
  return code.replace(new RegExp(`<\\/(${tag})`, 'gi'), '<\\/$1')
}

function rewritePreviewImports(js: string): string {
  return js
    .replace(
      REACTIVITY_IMPORT_RE,
      (_match, prefix: string, quote: string) => `${prefix}${quote}${REACTIVITY_DATA_URI}${quote}`,
    )
    .replace(
      DOM_IMPORT_RE,
      (_match, prefix: string, quote: string) => `${prefix}${quote}${DOM_DATA_URI}${quote}`,
    )
}

export function buildPreviewDoc(
  htmlCode: string,
  cssCode: string,
  jsCode: string,
  isDark: boolean,
  lang = 'zh-CN',
): string {
  const safeCss = escapeCloseTag(cssCode, 'style')
  const safeJs = escapeCloseTag(rewritePreviewImports(jsCode), 'script').replace(/<!--/g, '<\\!--')
  const styleBlock = safeCss.trim() ? `<style>${safeCss}</style>` : ''
  const scriptBlock = safeJs.trim() ? `<script type="module">\n${safeJs}\n${SCRIPT_CLOSE}` : ''
  return `<!doctype html><html lang="${lang}"${isDark ? ' class="dark"' : ''}><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>${PREVIEW_BASE_CSS}</style>${styleBlock}<script>${PREVIEW_THEME_SYNC_SCRIPT}${SCRIPT_CLOSE}</head><body>${htmlCode}${scriptBlock}</body></html>`
}

export function formatJsSize(text: string, isEn = false): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes === 0) return '0 B JS'
  const label = isEn ? 'Native JS' : '原生 JS'
  return bytes < 1024 ? `${label} ${bytes} B` : `${label} ${(bytes / 1024).toFixed(1)} kB`
}

export interface FormattedCompileError {
  code: string
  location: string
  message: string
}

interface CompileDiagnosticLike {
  code: string
  file: string
  line?: number
  column?: number
  message: string
}

export function formatCompileError(input: unknown): FormattedCompileError {
  if (input && typeof input === 'object' && 'code' in input && 'file' in input) {
    const diag = input as CompileDiagnosticLike
    const loc =
      diag.line !== undefined
        ? `${diag.file}:${diag.line}${diag.column !== undefined ? `:${diag.column}` : ''}`
        : diag.file
    return { code: diag.code, location: loc, message: diag.message }
  }
  return {
    code: 'COMPILE_ERROR',
    location: 'Playground.vue',
    message: input instanceof Error ? input.message : String(input),
  }
}

export function isDarkDocument(): boolean {
  return document.documentElement.classList.contains('dark')
}

export function postPreviewTheme(frame: HTMLIFrameElement | null, dark: boolean): void {
  frame?.contentWindow?.postMessage({ type: 'vst-theme', dark }, '*')
}

export interface PlaygroundEditorHandle {
  getValue: () => string
  setValue: (code: string) => void
  setDark: (dark: boolean) => void
  destroy: () => void
}

export type OutputLanguage = 'html' | 'css' | 'js'

export interface OutputViewerHandle {
  setContent: (code: string, language?: OutputLanguage) => void
  setDark: (dark: boolean) => void
  refresh: () => void
  destroy: () => void
}

function getOutputLanguageExtension(language: OutputLanguage): Extension {
  switch (language) {
    case 'html':
      return html()
    case 'css':
      return css()
    case 'js':
      return javascript()
  }
}

function createOutputViewer(options: {
  parent: HTMLElement
  initialDoc: string
  language: OutputLanguage
  dark: boolean
  ariaLabel: string
}): OutputViewerHandle {
  const themeCompartment = new Compartment()
  const languageCompartment = new Compartment()
  let currentLanguage: OutputLanguage = options.language

  const view = new EditorView({
    state: EditorState.create({
      doc: options.initialDoc,
      extensions: [
        lineNumbers(),
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        EditorView.lineWrapping,
        EditorState.tabSize.of(2),
        languageCompartment.of(getOutputLanguageExtension(options.language)),
        baseEditorTheme,
        readOnlyViewerTheme,
        themeCompartment.of(options.dark ? darkTheme : lightTheme),
        EditorView.contentAttributes.of({ 'aria-label': options.ariaLabel }),
      ],
    }),
    parent: options.parent,
  })

  return {
    setContent: (code: string, language?: OutputLanguage) => {
      const nextLanguage = language ?? currentLanguage
      const langChanged = nextLanguage !== currentLanguage
      const docChanged = view.state.doc.toString() !== code
      if (!langChanged && !docChanged) {
        view.requestMeasure()
        return
      }
      currentLanguage = nextLanguage
      view.dispatch({
        changes: docChanged ? { from: 0, to: view.state.doc.length, insert: code } : undefined,
        effects: langChanged
          ? languageCompartment.reconfigure(getOutputLanguageExtension(nextLanguage))
          : undefined,
      })
      if (langChanged) {
        view.scrollDOM.scrollTop = 0
        view.scrollDOM.scrollLeft = 0
      }
      view.requestMeasure()
    },
    setDark: (dark: boolean) => {
      view.dispatch({ effects: themeCompartment.reconfigure(dark ? darkTheme : lightTheme) })
    },
    refresh: () => view.requestMeasure(),
    destroy: () => view.destroy(),
  }
}

function createPlaygroundEditor(options: {
  parent: HTMLElement
  initialDoc: string
  dark: boolean
  ariaLabel: string
  onChange: (code: string) => void
}): PlaygroundEditorHandle {
  const themeCompartment = new Compartment()
  let suppressChange = false

  const view = new EditorView({
    state: EditorState.create({
      doc: options.initialDoc,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        EditorState.tabSize.of(2),
        indentUnit.of('  '),
        vue(),
        baseEditorTheme,
        themeCompartment.of(options.dark ? darkTheme : lightTheme),
        EditorView.contentAttributes.of({ 'aria-label': options.ariaLabel }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !suppressChange) {
            options.onChange(update.state.doc.toString())
          }
        }),
      ],
    }),
    parent: options.parent,
  })

  return {
    getValue: () => view.state.doc.toString(),
    setValue: (code: string) => {
      if (view.state.doc.toString() === code) return
      suppressChange = true
      try {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: code },
          selection: { anchor: 0 },
        })
        view.scrollDOM.scrollTop = 0
      } finally {
        suppressChange = false
      }
    },
    setDark: (dark: boolean) => {
      view.dispatch({ effects: themeCompartment.reconfigure(dark ? darkTheme : lightTheme) })
    },
    destroy: () => view.destroy(),
  }
}

export function mountPlaygroundWorkspace(options: {
  editorHost: HTMLElement | null
  outputHost: HTMLElement | null
  previewFrame: HTMLIFrameElement | null
  initialPresetId: PlaygroundPresetId
  resolvePresetCode: (presetId: string) => string
  editorAriaLabel: string
  outputAriaLabel: string
  initialOutputDoc: string
  onSourceChange: (code: string) => void
}): {
  editor: PlaygroundEditorHandle | null
  outputViewer: OutputViewerHandle | null
  syncIframeTheme: () => void
  initialCode: string
} {
  const initialCode = options.resolvePresetCode(options.initialPresetId)
  const dark = isDarkDocument()
  const editor = options.editorHost
    ? createPlaygroundEditor({
        parent: options.editorHost,
        initialDoc: initialCode,
        dark,
        ariaLabel: options.editorAriaLabel,
        onChange: options.onSourceChange,
      })
    : null
  const outputViewer = options.outputHost
    ? createOutputViewer({
        parent: options.outputHost,
        initialDoc: options.initialOutputDoc,
        language: 'html',
        dark,
        ariaLabel: options.outputAriaLabel,
      })
    : null
  const syncIframeTheme = () => postPreviewTheme(options.previewFrame, isDarkDocument())
  new MutationObserver(() => {
    const nextDark = isDarkDocument()
    editor?.setDark(nextDark)
    outputViewer?.setDark(nextDark)
    syncIframeTheme()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  return { editor, outputViewer, syncIframeTheme, initialCode }
}
