export const PANEL_STYLE = String.raw`
:root{--bg:#f7f8fa;--panel:#fff;--text:#1d2330;--muted:#667085;--line:#e4e7ec;--accent:#3b6ef6;--accent-bg:#eef3ff;--ok:#12805c;--ok-bg:#e3f6ee;--warn:#a15c00;--warn-bg:#fff1d6;--bad:#b42318;--bad-bg:#fee4e2;--code:#f2f4f7;--hl:#fff3bf}
:root[data-theme=dark]{--bg:#0f1218;--panel:#171b23;--text:#e6e9ef;--muted:#98a2b3;--line:#2a303c;--accent:#7c9cff;--accent-bg:#1d2740;--ok:#5fd3a6;--ok-bg:#12332a;--warn:#f5b85c;--warn-bg:#3a2b10;--bad:#ff8a80;--bad-bg:#3d1714;--code:#1d222c;--hl:#4a3f12}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:14px/1.55 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:14px 24px;background:var(--panel);border-bottom:1px solid var(--line)}
header h1{font-size:16px;margin:0 8px 0 0}
.chips{display:flex;flex-wrap:wrap;gap:8px;flex:1}
.chip{padding:2px 10px;border-radius:999px;background:var(--code);color:var(--muted);font-size:12px}
button,input{font:inherit;color:inherit}
button.theme{border:1px solid var(--line);background:var(--panel);border-radius:6px;padding:4px 10px;cursor:pointer}
nav{display:flex;gap:4px;padding:0 24px;background:var(--panel);border-bottom:1px solid var(--line)}
nav button{border:0;background:none;padding:10px 14px;cursor:pointer;color:var(--muted);border-bottom:2px solid transparent}
nav button.on{color:var(--accent);border-color:var(--accent);font-weight:600}
main{padding:20px 24px;max-width:1600px;margin:0 auto}
.hide{display:none!important}
.toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}
input.filter{width:100%;max-width:360px;padding:6px 10px;border:1px solid var(--line);border-radius:6px;background:var(--panel)}
#components input.filter{margin-bottom:12px}
.notice{font-size:12px;color:var(--muted);background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:6px 10px}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden}
th,td{padding:8px 12px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap}
th{font-size:12px;color:var(--muted);font-weight:600;background:var(--code)}
td.num,th.num{font-variant-numeric:tabular-nums;text-align:right}
td code,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
.file-link{border:0;background:none;padding:1px 3px;margin:0 -3px;border-radius:4px;color:var(--accent);cursor:pointer;text-align:left;text-decoration:none}
.file-link:hover,.file-link:focus-visible{background:var(--accent-bg);text-decoration:underline;outline:none}
.mini-btn{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:5px;padding:2px 8px;font-size:12px;cursor:pointer;margin-left:6px}
.mini-btn:hover,.mini-btn:focus-visible{color:var(--accent);border-color:var(--accent);outline:none}
.detail-row td{background:var(--bg);white-space:normal;padding:12px 16px}
.attr-block{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:10px 12px;margin-bottom:8px}
.attr-block:last-child{margin-bottom:0}
.attr-title{font-size:12px;font-weight:600;color:var(--muted);margin:0 0 6px}
.chain{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:6px}
.chain-node{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:5px;background:var(--code)}
.chain-sep{color:var(--muted);font-size:12px}
.used-list{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.used-item{display:inline-flex;align-items:center;gap:4px;font-size:12px;background:var(--code);padding:2px 6px;border-radius:5px}
.badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;margin-right:4px}
.b-static,.b-erased{background:var(--ok-bg);color:var(--ok)}
.b-runtime{background:var(--warn-bg);color:var(--warn)}
.b-kind{background:var(--code);color:var(--muted)}
.layout{display:grid;grid-template-columns:300px 1fr;gap:16px;align-items:start}
.list{background:var(--panel);border:1px solid var(--line);border-radius:8px;max-height:78vh;overflow:auto}
.list button{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;padding:8px 12px;cursor:pointer}
.list button.on{background:var(--code)}
.list .name{display:block;word-break:break-all}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:14px 16px;margin-bottom:14px}
.card h2{font-size:14px;margin:0 0 8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.card ul{margin:0;padding-left:18px}
.reason{margin:8px 0;padding-left:8px;border-left:2px solid var(--warn-bg)}
.reason .loc{color:var(--accent);font-family:ui-monospace,Menlo,monospace}
.hint{margin:4px 0 0;padding:4px 8px;font-size:12px;color:var(--muted);background:var(--code);border-radius:4px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.pane{background:var(--panel);border:1px solid var(--line);border-radius:8px;min-width:0}
.pane h3{margin:0;padding:8px 12px;font-size:12px;border-bottom:1px solid var(--line);display:flex;gap:6px;align-items:center;color:var(--muted)}
.pane h3 button{border:0;background:none;cursor:pointer;color:var(--muted);padding:2px 8px;border-radius:4px}
.pane h3 button.on{background:var(--code);color:var(--text)}
pre.code{margin:0;padding:8px 0;overflow:auto;max-height:62vh;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
pre.code .ln{display:block;padding:0 12px 0 0;white-space:pre}
pre.code .ln i{display:inline-block;width:38px;text-align:right;margin-right:10px;color:var(--muted);font-style:normal;user-select:none}
pre.code .ln.hl{background:var(--hl)}
.empty{color:var(--muted);padding:24px;text-align:center}
.err{color:var(--bad);background:var(--bad-bg);padding:8px 12px;border-radius:6px;margin-bottom:12px}
.toast{position:fixed;right:20px;bottom:20px;max-width:420px;padding:8px 12px;border-radius:6px;font-size:12.5px;border:1px solid var(--line);background:var(--panel);color:var(--text);box-shadow:0 4px 14px rgba(0,0,0,.14);z-index:20}
.toast.ok{border-color:var(--ok);background:var(--ok-bg);color:var(--ok)}
.toast.err{border-color:var(--bad);background:var(--bad-bg);color:var(--bad)}
@media (max-width:980px){.layout,.cols{grid-template-columns:1fr}}
`
