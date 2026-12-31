import { basicSetup } from 'codemirror'
import { indentWithTab } from '@codemirror/commands'
import { css } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import { vue } from '@codemirror/lang-vue'
import { defaultHighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView, keymap, lineNumbers } from '@codemirror/view'
import domRuntimeRaw from '@vue-static-template/core/dom?raw'
import reactivityRuntimeRaw from '@vue-static-template/core/reactivity?raw'
import { PREVIEW_BASE_CSS, PREVIEW_THEME_SYNC_SCRIPT } from './preview-shell'
export {
  buildDistFilesFromSfc,
  formatDistSummary,
  renderDistTree,
  type DistOutputFile,
} from './dist-tree'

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

export function buildPreviewDoc(html: string, css: string, js: string, isDark: boolean): string {
  const safeCss = escapeCloseTag(css, 'style')
  const safeJs = escapeCloseTag(rewritePreviewImports(js), 'script').replace(/<!--/g, '<\\!--')
  const styleBlock = safeCss.trim() ? `<style>${safeCss}</style>` : ''
  const scriptBlock = safeJs.trim() ? `<script type="module">\n${safeJs}\n${SCRIPT_CLOSE}` : ''
  return `<!doctype html><html lang="zh-CN"${isDark ? ' class="dark"' : ''}><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>${PREVIEW_BASE_CSS}</style>${styleBlock}<script>${PREVIEW_THEME_SYNC_SCRIPT}${SCRIPT_CLOSE}</head><body>${html}${scriptBlock}</body></html>`
}

export function formatJsSize(text: string, isEn = false): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes === 0) return '0 B JS'
  const label = isEn ? 'Light JS' : '轻量 JS'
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

export interface PlaygroundEditorOptions {
  parent: HTMLElement
  initialDoc: string
  dark: boolean
  onChange: (code: string) => void
}

export interface PlaygroundEditorHandle {
  getValue: () => string
  setValue: (code: string) => void
  setDark: (dark: boolean) => void
  destroy: () => void
}

export type OutputLanguage = 'html' | 'css' | 'js'

export interface OutputViewerOptions {
  parent: HTMLElement
  initialDoc: string
  language: OutputLanguage
  dark: boolean
}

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

const baseEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    fontFamily:
      "var(--ui-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace)",
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'inherit',
    lineHeight: '1.65',
  },
  '.cm-content': {
    padding: '12px 0',
  },
  '.cm-line': {
    padding: '0 14px',
  },
  '.cm-gutters': {
    borderRight: '1px solid var(--ui-border)',
    userSelect: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 10px 0 14px',
    minWidth: '38px',
  },
  '.cm-foldGutter .cm-gutterElement': {
    padding: '0 4px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
})

const lightTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'var(--ui-page-bg)',
      color: 'var(--ui-heading)',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--ui-light)',
      color: 'var(--ui-gray)',
    },
    '.cm-activeLine': {
      backgroundColor: 'color-mix(in srgb, var(--ui-light) 85%, transparent)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--ui-list-selected)',
      color: 'var(--ui-blue)',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'var(--ui-blue)',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'color-mix(in srgb, var(--ui-blue) 18%, transparent)',
      },
  },
  { dark: false },
)

const darkTheme = [
  oneDark,
  EditorView.theme(
    {
      '&': {
        backgroundColor: 'var(--ui-page-bg)',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--ui-white)',
        borderRight: '1px solid var(--ui-border)',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(250, 250, 250, 0.04)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'var(--ui-list-selected)',
        color: 'var(--ui-blue)',
      },
    },
    { dark: true },
  ),
]

const readOnlyViewerTheme = EditorView.theme({
  '.cm-content': {
    cursor: 'text',
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'transparent',
  },
})

export function createOutputViewer(options: OutputViewerOptions): OutputViewerHandle {
  const themeCompartment = new Compartment()
  const languageCompartment = new Compartment()
  let currentLanguage: OutputLanguage = options.language

  const state = EditorState.create({
    doc: options.initialDoc,
    extensions: [
      lineNumbers(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      EditorView.lineWrapping,
      EditorState.tabSize.of(2),
      languageCompartment.of(getOutputLanguageExtension(options.language)),
      baseEditorTheme,
      readOnlyViewerTheme,
      themeCompartment.of(options.dark ? darkTheme : lightTheme),
      EditorView.contentAttributes.of({ 'aria-label': '编译产物只读代码视图' }),
    ],
  })

  const view = new EditorView({
    state,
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
      view.dispatch({
        effects: themeCompartment.reconfigure(dark ? darkTheme : lightTheme),
      })
    },
    refresh: () => {
      view.requestMeasure()
    },
    destroy: () => {
      view.destroy()
    },
  }
}

export function createPlaygroundEditor(options: PlaygroundEditorOptions): PlaygroundEditorHandle {
  const themeCompartment = new Compartment()
  let suppressChange = false

  const state = EditorState.create({
    doc: options.initialDoc,
    extensions: [
      basicSetup,
      keymap.of([indentWithTab]),
      EditorState.tabSize.of(2),
      indentUnit.of('  '),
      vue(),
      baseEditorTheme,
      themeCompartment.of(options.dark ? darkTheme : lightTheme),
      EditorView.contentAttributes.of({ 'aria-label': 'Vue SFC 源码编辑器' }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !suppressChange) {
          options.onChange(update.state.doc.toString())
        }
      }),
    ],
  })

  const view = new EditorView({
    state,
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
      view.dispatch({
        effects: themeCompartment.reconfigure(dark ? darkTheme : lightTheme),
      })
    },
    destroy: () => {
      view.destroy()
    },
  }
}

export function mountPlaygroundWorkspace(options: {
  editorHost: HTMLElement | null
  outputHost: HTMLElement | null
  previewFrame: HTMLIFrameElement | null
  initialDoc: string
  onSourceChange: (code: string) => void
}): {
  editor: PlaygroundEditorHandle | null
  outputViewer: OutputViewerHandle | null
  syncIframeTheme: () => void
} {
  const dark = isDarkDocument()
  const editor = options.editorHost
    ? createPlaygroundEditor({
        parent: options.editorHost,
        initialDoc: options.initialDoc,
        dark,
        onChange: options.onSourceChange,
      })
    : null
  const outputViewer = options.outputHost
    ? createOutputViewer({
        parent: options.outputHost,
        initialDoc: '<!-- 正在编译⋯⋯ -->',
        language: 'html',
        dark,
      })
    : null
  const syncIframeTheme = () => postPreviewTheme(options.previewFrame, isDarkDocument())
  new MutationObserver(() => {
    const nextDark = isDarkDocument()
    editor?.setDark(nextDark)
    outputViewer?.setDark(nextDark)
    syncIframeTheme()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  return { editor, outputViewer, syncIframeTheme }
}
