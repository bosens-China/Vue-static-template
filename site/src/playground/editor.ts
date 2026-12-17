import { basicSetup } from 'codemirror'
import { indentWithTab } from '@codemirror/commands'
import { vue } from '@codemirror/lang-vue'
import { indentUnit } from '@codemirror/language'
import { Compartment, EditorState } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView, keymap } from '@codemirror/view'
import { PREVIEW_BASE_CSS, PREVIEW_THEME_SYNC_SCRIPT } from './preview-shell'

const SCRIPT_CLOSE = '<' + '/script>'

function escapeCloseTag(code: string, tag: string): string {
  return code.replace(new RegExp(`<\\/${tag}`, 'gi'), `<\\/${tag}`)
}

export function buildPreviewDoc(html: string, css: string, js: string, isDark: boolean): string {
  const safeCss = escapeCloseTag(css, 'style')
  const safeJs = escapeCloseTag(js, 'script')
  const styleBlock = safeCss.trim() ? `<style>${safeCss}</style>` : ''
  const scriptBlock = safeJs.trim() ? `<script type="module">\n${safeJs}\n${SCRIPT_CLOSE}` : ''
  return `<!doctype html><html lang="zh-CN"${isDark ? ' class="dark"' : ''}><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><style>${PREVIEW_BASE_CSS}</style>${styleBlock}<script>${PREVIEW_THEME_SYNC_SCRIPT}${SCRIPT_CLOSE}</head><body>${html}${scriptBlock}</body></html>`
}

export function formatJsSize(text: string): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes === 0) return '0 B JS'
  return bytes < 1024 ? `轻量 JS ${bytes} B` : `轻量 JS ${(bytes / 1024).toFixed(1)} kB`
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

const baseEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    fontFamily:
      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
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
    borderRight: '1px solid hsl(var(--border))',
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
      backgroundColor: 'hsl(var(--background))',
      color: 'hsl(var(--foreground))',
    },
    '.cm-gutters': {
      backgroundColor: 'hsl(var(--muted) / 0.35)',
      color: 'hsl(var(--muted-foreground))',
    },
    '.cm-activeLine': {
      backgroundColor: 'hsl(var(--muted) / 0.45)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'hsl(var(--primary-soft))',
      color: 'hsl(var(--primary))',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'hsl(var(--primary))',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'hsl(var(--primary) / 0.16)',
      },
  },
  { dark: false },
)

const darkTheme = [
  oneDark,
  EditorView.theme(
    {
      '&': {
        backgroundColor: 'hsl(var(--background))',
      },
      '.cm-gutters': {
        backgroundColor: 'hsl(var(--card))',
        borderRight: '1px solid hsl(var(--border))',
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'hsl(var(--primary-soft))',
        color: 'hsl(var(--primary))',
      },
    },
    { dark: true },
  ),
]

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
