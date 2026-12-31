export interface EnPlaygroundPresetMeta {
  label: string
  chip?: string
  summary: string
}

export const enPlaygroundUi = {
  metaTitle: 'Playground · Vue Static Template',
  metaDescription:
    'Edit and compile Vue 3 SFCs directly in the browser, inspect live preview output, and explore the full dist/ directory tree.',
  title: 'Playground',
  presetAriaLabel: 'Example presets',
  outputAriaLabel: 'Compiled output view',
  distTreeAriaLabel: 'Output file tree',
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
} as const

export const enPlaygroundPresets: Record<string, EnPlaygroundPresetMeta> = {
  counter: {
    label: 'Counter',
    summary: 'ref, computed, @click, and <style scoped> compiled into lightweight native ESM.',
  },
  'static-card': {
    label: 'Static Card',
    chip: '0 B JS',
    summary: 'Static constant arrays and v-for expand at compile time to pure HTML with 0 B JS.',
  },
  'dynamic-list': {
    label: 'Dynamic List',
    summary: 'Combines v-model, v-for, v-if / v-else, and v-show in a single component.',
  },
  'error-demo': {
    label: 'Error Demo',
    summary:
      'Intentionally uses a disallowed lifecycle hook to trigger diagnostics with line and column info.',
  },
}
