const RESERVED_VT_KEYWORDS = new Set([
  'none',
  'auto',
  'initial',
  'inherit',
  'unset',
  'revert',
  'revert-layer',
])

export function sanitizeViewTransitionIdent(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!cleaned || RESERVED_VT_KEYWORDS.has(cleaned)) {
    return ''
  }
  if (/^(?:\d|--)/.test(cleaned)) {
    return `lu-vt-${cleaned.replace(/^-+/, '')}`
  }
  return cleaned
}

export function deriveSiderViewTransitionIdent(siderPersistKey: string): string {
  const slug = sanitizeViewTransitionIdent(siderPersistKey)
  if (!slug) {
    return ''
  }
  return slug.startsWith('lu-sider-') ? slug : `lu-sider-${slug}`
}

export function escapeInlineScriptString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function buildSiderPersistScript(siderPersistKey: string): string {
  const trimmed = siderPersistKey.trim()
  if (!trimmed) {
    return ''
  }
  const keyJson = escapeInlineScriptString(trimmed)
  return [
    '(function(){',
    `var k="lu-sider:"+${keyJson};`,
    'var cs=document.currentScript;',
    'var aside=cs&&cs.parentElement&&cs.parentElement.previousElementSibling;',
    'if(!aside)return;',
    'var scroller=aside.querySelector(".lu-sider-in > .lu-scrollbar")||aside.querySelector(".lu-layout-sider-scroll")||aside.querySelector(".lu-scrollbar")||aside;',
    'var saved=null;',
    'try{saved=sessionStorage.getItem(k)}catch(e){}',
    'var hasSaved=saved!==null&&saved!==""&&!isNaN(Number(saved));',
    'if(hasSaved){scroller.scrollTop=Math.max(0,Number(saved))}',
    'var active=scroller.querySelector(\'[aria-current="page"],.lu-menu-link--active\');',
    'if(active&&scroller.clientHeight>0){',
    'var sr=scroller.getBoundingClientRect(),ar=active.getBoundingClientRect(),m=24;',
    'if(ar.height>0&&(!hasSaved||sr.top+m>ar.top||ar.bottom>sr.bottom-m)){',
    'scroller.scrollTop=Math.max(0,scroller.scrollTop+(ar.top+ar.height/2)-(sr.top+sr.height/2))',
    '}',
    '}',
    'var save=function(){if(!(scroller.clientHeight>0))return;try{sessionStorage.setItem(k,String(Math.round(scroller.scrollTop)))}catch(e){}};',
    'scroller.addEventListener("scroll",save,{passive:true});',
    'aside.addEventListener("click",save,{capture:true});',
    'typeof window!=="undefined"&&window.addEventListener("pagehide",save);',
    '})();',
  ].join('')
}

export function buildSiderPersistHtml(siderPersistKey: string): string {
  const script = buildSiderPersistScript(siderPersistKey)
  return script ? `<script>${script}</script>` : ''
}
