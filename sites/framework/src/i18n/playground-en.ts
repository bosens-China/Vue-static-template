export interface EnPlaygroundPresetMeta {
  label: string
  chip?: string
  summary: string
  docLabel: string
}

export const enPlaygroundUi = {
  metaTitle: 'Playground · Vue Static Template',
  metaDescription:
    'Edit and compile Vue 3 SFCs directly in the browser, inspect live preview output, and explore the full dist/ directory tree.',
  title: 'Playground',
  presetAriaLabel: 'Example presets',
  outputAriaLabel: 'Compiled output view',
  distTreeAriaLabel: 'Output file tree',
  editorAriaLabel: 'Vue SFC source editor',
  outputViewerAriaLabel: 'Compiled output read-only code viewer',
  initialCompilingComment: '<!-- Compiling... -->',
  initializingStatus: 'Initializing compiler...',
  compileSuccessPrefix: 'Compiled',
  compileFailedStatus: 'Compile failed',
  resetButton: 'Reset',
  copyButton: 'Copy file',
  copiedButton: 'Copied',
  tabPreview: 'Live Preview',
  tabDist: 'Output (dist/)',
  previewTitle: 'Live preview',
  previewPausedTitle: 'Live preview paused',
  previewPausedDescription:
    'Fix the compile error in the editor on the left to resume the live preview automatically.',
  openInDocs: 'Open in Docs',
} as const

export const enPlaygroundPresets: Record<string, EnPlaygroundPresetMeta> = {
  counter: {
    label: 'Counter',
    summary: 'Scalar ref, computed, @click, and <style scoped> compiled with 0 B runtime erasure.',
    docLabel: 'Reactivity Guide',
  },
  'static-card': {
    label: 'Static Card',
    chip: '0 B JS',
    summary: 'Static constant arrays and v-for expand at compile time to pure HTML with 0 B JS.',
    docLabel: 'Static Syntax Guide',
  },
  'dynamic-list': {
    label: 'Dynamic List',
    summary: 'Combines v-model, v-for, v-if / v-else, and v-show with the lazy Proxy kernel.',
    docLabel: 'Reactivity Guide',
  },
  'error-demo': {
    label: 'Error Demo',
    summary:
      'Intentionally uses a disallowed lifecycle hook to trigger diagnostics with line and column info.',
    docLabel: 'Error Reference',
  },
}
