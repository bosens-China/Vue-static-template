export const PREVIEW_BASE_CSS = `:root {
  --bg: #ffffff;
  --surface: #ffffff;
  --surface-muted: #f1f5f9;
  --text: #0f172a;
  --text-muted: #64748b;
  --border: #e2e8f0;
  --primary: #0e9f6e;
  --primary-fg: #ffffff;
  --primary-soft: #ecfdf5;
  --danger: #dc2626;
  color-scheme: light;
}

html.dark {
  --bg: #0b1120;
  --surface: #111827;
  --surface-muted: #1e293b;
  --text: #f8fafc;
  --text-muted: #94a3b8;
  --border: #1e293b;
  --primary: #34d399;
  --primary-fg: #052e23;
  --primary-soft: rgba(16, 185, 129, 0.16);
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
  padding: 20px;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  font-family:
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'PingFang SC',
    'Hiragino Sans GB',
    'Microsoft YaHei',
    'Noto Sans CJK SC',
    sans-serif;
  line-height: 1.5;
}

button,
input,
textarea,
select {
  font: inherit;
}

pre,
code,
kbd,
samp {
  font-family:
    'Cascadia Mono',
    'Cascadia Code',
    Consolas,
    ui-monospace,
    SFMono-Regular,
    Menlo,
    Monaco,
    'PingFang SC',
    'Microsoft YaHei',
    'Noto Sans CJK SC',
    monospace;
}

::-webkit-scrollbar {
  width: 7px;
  height: 7px;
}

::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  border-radius: 9999px;
  border: 1px solid transparent;
  background-color: rgba(148, 163, 184, 0.5);
  background-clip: content-box;
}

::-webkit-scrollbar-thumb:hover {
  background-color: rgba(100, 116, 139, 0.78);
}

::-webkit-scrollbar-corner {
  background: transparent;
}

@supports not selector(::-webkit-scrollbar) {
  * {
    scrollbar-width: thin;
    scrollbar-color: rgba(148, 163, 184, 0.55) transparent;
  }
}`

export const PREVIEW_THEME_SYNC_SCRIPT = `window.addEventListener('message', (event) => {
  const data = event.data
  if (data && typeof data === 'object' && data.type === 'vst-theme') {
    document.documentElement.classList.toggle('dark', Boolean(data.dark))
  }
})`
