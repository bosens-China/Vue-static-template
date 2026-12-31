export const PREVIEW_BASE_CSS = `:root {
  --bg: #ffffff;
  --surface: #ffffff;
  --surface-muted: #f6f8fa;
  --text: #1f2328;
  --text-muted: #57606a;
  --border: #d8dee4;
  --primary: #059669;
  --primary-fg: #ffffff;
  --primary-soft: #ecfdf5;
  --danger: #cf222e;
  color-scheme: light;
}

html.dark {
  --bg: #0d1117;
  --surface: #161b22;
  --surface-muted: #1c2128;
  --text: #e6edf3;
  --text-muted: #8b949e;
  --border: #30363d;
  --primary: #34d399;
  --primary-fg: #052e23;
  --primary-soft: rgba(52, 211, 153, 0.14);
  --danger: #f87171;
  color-scheme: dark;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 24px;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  font-family:
    'Inter',
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'PingFang SC',
    'Hiragino Sans GB',
    'Microsoft YaHei',
    sans-serif;
  line-height: 1.55;
}

button,
input,
textarea,
select {
  font: inherit;
}

button:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

pre,
code,
kbd,
samp {
  font-family:
    'JetBrains Mono',
    ui-monospace,
    SFMono-Regular,
    Menlo,
    Monaco,
    Consolas,
    monospace;
}`

export const PREVIEW_THEME_SYNC_SCRIPT = `window.addEventListener('message', (event) => {
  const data = event.data
  if (data && typeof data === 'object' && data.type === 'vst-theme') {
    document.documentElement.classList.toggle('dark', Boolean(data.dark))
  }
})`
