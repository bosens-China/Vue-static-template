import { syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'
import { EditorView } from '@codemirror/view'

type CodeMirrorHighlighter = Parameters<typeof syntaxHighlighting>[0]

const GITHUB_LIGHT_TOKEN_CLASSES: Readonly<Record<string, string>> = {
  tagName: 'cm-gh-tag',
  inserted: 'cm-gh-tag',
  attributeName: 'cm-gh-attr',
  propertyName: 'cm-gh-attr',
  labelName: 'cm-gh-attr',
  macroName: 'cm-gh-attr',
  number: 'cm-gh-num',
  integer: 'cm-gh-num',
  float: 'cm-gh-num',
  bool: 'cm-gh-num',
  atom: 'cm-gh-num',
  color: 'cm-gh-num',
  unit: 'cm-gh-num',
  'constant(name)': 'cm-gh-num',
  'standard(name)': 'cm-gh-num',
  'special(variableName)': 'cm-gh-num',
  string: 'cm-gh-str',
  attributeValue: 'cm-gh-str',
  'special(string)': 'cm-gh-str',
  regexp: 'cm-gh-str',
  escape: 'cm-gh-str',
  character: 'cm-gh-str',
  url: 'cm-gh-str',
  link: 'cm-gh-str',
  keyword: 'cm-gh-kw',
  modifier: 'cm-gh-kw',
  operator: 'cm-gh-kw',
  self: 'cm-gh-kw',
  deleted: 'cm-gh-kw',
  'function(variableName)': 'cm-gh-fn',
  'function(propertyName)': 'cm-gh-fn',
  'function(name)': 'cm-gh-fn',
  typeName: 'cm-gh-fn',
  className: 'cm-gh-fn',
  namespace: 'cm-gh-fn',
  annotation: 'cm-gh-fn',
  comment: 'cm-gh-cmt',
  meta: 'cm-gh-cmt',
  processingInstruction: 'cm-gh-cmt',
  punctuation: 'cm-gh-punct',
  derefOperator: 'cm-gh-punct',
  invalid: 'cm-gh-invalid',
}

const githubLightHighlighter: CodeMirrorHighlighter = {
  style(tags) {
    let classes = ''
    for (const tag of tags) {
      for (const candidate of tag.set) {
        const cls = GITHUB_LIGHT_TOKEN_CLASSES[candidate.toString()]
        if (cls) {
          classes = classes ? `${classes} ${cls}` : cls
          break
        }
      }
    }
    return classes || null
  },
}

export const baseEditorTheme: Extension = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    fontFamily: 'var(--fw-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  },
  '.cm-scroller': { overflow: 'auto', fontFamily: 'inherit', lineHeight: '1.65' },
  '.cm-content': { padding: '12px 0' },
  '.cm-line': { padding: '0 14px' },
  '.cm-gutters': { userSelect: 'none' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 14px', minWidth: '38px' },
  '&.cm-focused': { outline: 'none' },
})

export const lightTheme: Extension = [
  syntaxHighlighting(githubLightHighlighter),
  EditorView.theme(
    {
      '&': { backgroundColor: '#ffffff', color: '#1f2328' },
      '.cm-gutters': {
        backgroundColor: '#f8fafc',
        color: '#8c959f',
        borderRight: '1px solid #e6ebf1',
      },
      '.cm-activeLine': { backgroundColor: 'rgba(5, 150, 105, 0.045)' },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(5, 150, 105, 0.1)',
        color: '#059669',
        fontWeight: '600',
      },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        { backgroundColor: 'rgba(5, 150, 105, 0.16)' },
      '&.cm-focused .cm-matchingBracket': { backgroundColor: 'rgba(5, 150, 105, 0.18)' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#059669' },
      '.cm-gh-tag': { color: '#116329' },
      '.cm-gh-attr': { color: '#0550ae' },
      '.cm-gh-str': { color: '#0a3069' },
      '.cm-gh-kw': { color: '#cf222e' },
      '.cm-gh-fn': { color: '#8250df' },
      '.cm-gh-cmt': { color: '#6e7781', fontStyle: 'italic' },
      '.cm-gh-num': { color: '#0550ae' },
      '.cm-gh-punct': { color: '#57606a' },
      '.cm-gh-invalid': { color: '#cf222e', textDecoration: 'underline wavy' },
    },
    { dark: false },
  ),
]

export const darkTheme: Extension = [
  syntaxHighlighting(oneDarkHighlightStyle),
  EditorView.theme(
    {
      '&': { backgroundColor: '#0d1117', color: '#e6edf3' },
      '.cm-content': { caretColor: '#34d399' },
      '.cm-gutters': {
        backgroundColor: '#161b22',
        color: '#6e7681',
        borderRight: '1px solid #262c36',
      },
      '.cm-activeLine': { backgroundColor: 'rgba(52, 211, 153, 0.055)' },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(52, 211, 153, 0.14)',
        color: '#34d399',
        fontWeight: '600',
      },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        { backgroundColor: 'rgba(52, 211, 153, 0.22)' },
      '&.cm-focused .cm-matchingBracket': { backgroundColor: 'rgba(52, 211, 153, 0.22)' },
      '.cm-selectionMatch': { backgroundColor: 'rgba(52, 211, 153, 0.12)' },
      '.cm-searchMatch': {
        backgroundColor: 'rgba(56, 139, 253, 0.28)',
        outline: '1px solid rgba(56, 139, 253, 0.55)',
      },
      '.cm-panels': { backgroundColor: '#161b22', color: '#e6edf3' },
      '.cm-foldPlaceholder': {
        backgroundColor: 'transparent',
        border: 'none',
        color: '#8b949e',
      },
      '.cm-tooltip': { border: '1px solid #30363d', backgroundColor: '#161b22', color: '#e6edf3' },
      '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
        backgroundColor: '#1f2631',
        color: '#e6edf3',
      },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#34d399' },
    },
    { dark: true },
  ),
]

export const readOnlyViewerTheme: Extension = EditorView.theme({
  '.cm-content': { cursor: 'text' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'transparent' },
})
