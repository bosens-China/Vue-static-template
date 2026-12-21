export const PANEL_SCRIPT = String.raw`
(function () {
  var $ = function (id) { return document.getElementById(id) }
  var state = { data: null, tab: 'overview', selected: null, view: 'js', q: '', cq: '' }
  var TIER = { static: '静态 0 B JS', erased: '已擦除 0 B 运行时', runtime: '共享响应式运行时', unknown: '无法编译（未知）' }

  function el(tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined) n.textContent = text
    return n
  }
  function fmt(b) {
    if (b === 0) return '0 B'
    if (b < 1024) return b + ' B'
    return (b / 1024).toFixed(1) + ' KB'
  }
  function badge(cls, text) { return el('span', 'badge ' + cls, text) }
  function tierBadge(tier) { return badge(tier === 'unknown' ? 'b-kind' : 'b-' + tier, TIER[tier]) }

  function theme() {
    var saved = localStorage.getItem('vst-devtools-theme')
    var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }
  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme')
    var next = cur === 'dark' ? 'light' : 'dark'
    localStorage.setItem('vst-devtools-theme', next)
    document.documentElement.setAttribute('data-theme', next)
  }

  function renderChips() {
    var s = state.data.summary
    var box = $('chips')
    box.textContent = ''
    ;[
      s.pages + ' 个页面',
      s.staticPages + ' 个 0 B 静态页',
      s.runtimePages + ' 个页面加载共享运行时',
      s.components + ' 个组件',
      s.staticComponents + ' 静态 / ' + s.erasedComponents + ' 已擦除 / ' + s.runtimeComponents + ' 运行时'
    ].forEach(function (t) { box.appendChild(el('span', 'chip', t)) })
  }

  function renderOverview() {
    var root = $('overview')
    root.textContent = ''
    var input = el('input', 'filter')
    input.placeholder = '过滤路由或文件…'
    input.value = state.q
    input.oninput = function () { state.q = input.value; renderOverview(); $('overview').querySelector('input').focus() }
    root.appendChild(input)
    var table = el('table')
    var head = el('tr')
    ;['路由', '入口文件', 'HTML', 'CSS', 'JS', '标记'].forEach(function (h, i) {
      head.appendChild(el('th', i >= 2 && i <= 4 ? 'num' : '', h))
    })
    table.appendChild(head)
    var q = state.q.toLowerCase()
    state.data.pages.filter(function (p) {
      return !q || p.routePath.toLowerCase().indexOf(q) >= 0 || p.entryFile.toLowerCase().indexOf(q) >= 0
    }).forEach(function (p) {
      var tr = el('tr')
      var route = el('td'); route.appendChild(el('code', '', p.routePath)); tr.appendChild(route)
      var entry = el('td'); entry.appendChild(el('code', '', p.entryFile)); tr.appendChild(entry)
      tr.appendChild(el('td', 'num', fmt(p.htmlBytes)))
      tr.appendChild(el('td', 'num', fmt(p.cssBytes)))
      tr.appendChild(el('td', 'num', fmt(p.jsBytes)))
      var tags = el('td')
      if (p.isStatic) tags.appendChild(badge('b-static', '0 B 静态'))
      if (p.usesReactivityRuntime) tags.appendChild(badge('b-runtime', '共享运行时'))
      if (!p.isStatic && !p.usesReactivityRuntime) tags.appendChild(badge('b-erased', '已擦除'))
      tr.appendChild(tags)
      table.appendChild(tr)
    })
    root.appendChild(table)
    if (!state.data.pages.length) root.appendChild(el('div', 'empty', '没有发现页面'))
  }

  function codeBlock(text, hlLines) {
    var pre = el('pre', 'code')
    var lines = (text || '').split('\n')
    lines.forEach(function (line, i) {
      var row = el('span', 'ln' + (hlLines && hlLines[i + 1] ? ' hl' : ''))
      row.appendChild(el('i', '', String(i + 1)))
      row.appendChild(document.createTextNode(line))
      pre.appendChild(row)
    })
    return pre
  }

  function renderDetail(c) {
    var box = $('detail')
    box.textContent = ''
    if (!c) { box.appendChild(el('div', 'empty', '请选择左侧组件')); return }
    var head = el('div', 'card')
    var h = el('h2'); h.appendChild(el('span', 'mono', c.file)); head.appendChild(h)
    head.appendChild(tierBadge(c.tier)); head.appendChild(badge('b-kind', c.kind))
    head.appendChild(el('span', 'chip', 'HTML ' + fmt(c.htmlBytes) + ' · JS ' + fmt(c.jsBytes) + ' · CSS ' + fmt(c.cssBytes)))
    box.appendChild(head)
    if (c.compileError) box.appendChild(el('div', 'err', '独立编译失败：' + c.compileError))

    var check = el('div', 'card')
    check.appendChild(el('h2', '', '擦除清单'))
    var ul = el('ul')
    if (c.tier === 'static') {
      ul.appendChild(el('li', '', c.jsBytes > 0
        ? '组件自身没有客户端状态或浏览器逻辑，仅包含子组件启动代码（' + fmt(c.jsBytes) + '）。'
        : '没有产出客户端 JS：0 B。'))
    }
    if (c.tier === 'erased') {
      ul.appendChild(el('li', '', '响应式状态已在编译期证明为局部标量并擦除，不加载共享运行时。'))
      c.erasedBindings.forEach(function (b) {
        ul.appendChild(el('li', 'mono', b.kind + ' ' + b.symbol + ' → 第 ' + b.line + ' 行（已擦除）'))
      })
    }
    if (c.tier === 'runtime') {
      ul.appendChild(el('li', '', '需要 @vue-static-template/core/reactivity，原因如下：'))
    }
    check.appendChild(ul)
    var hl = {}
    c.reasons.forEach(function (r) {
      if (r.line) hl[r.line] = true
      var p = el('div', 'reason')
      var loc = r.line ? ('L' + r.line + (r.column ? ':' + r.column : '')) : ''
      p.appendChild(el('span', 'loc', loc + ' '))
      p.appendChild(badge('b-runtime', r.code + (r.inferred ? '（推断）' : '')))
      if (r.symbol) p.appendChild(el('code', '', r.symbol + ' '))
      p.appendChild(document.createTextNode(r.message))
      check.appendChild(p)
    })
    box.appendChild(check)

    var cols = el('div', 'cols')
    var left = el('div', 'pane')
    left.appendChild(el('h3', '', '源码 .vue'))
    left.appendChild(codeBlock(c.source, hl))
    var right = el('div', 'pane')
    var tabs = el('h3')
    tabs.appendChild(document.createTextNode('编译产物'))
    ;['js', 'html', 'css'].forEach(function (v) {
      var b = el('button', state.view === v ? 'on' : '', v.toUpperCase())
      b.onclick = function () { state.view = v; renderDetail(c) }
      tabs.appendChild(b)
    })
    right.appendChild(tabs)
    var out = c[state.view]
    right.appendChild(out ? codeBlock(out) : el('div', 'empty', '空（0 B）'))
    cols.appendChild(left); cols.appendChild(right)
    box.appendChild(cols)
  }

  function renderComponents() {
    var list = $('clist')
    list.textContent = ''
    var q = state.cq.toLowerCase()
    var items = state.data.components.filter(function (c) { return !q || c.file.toLowerCase().indexOf(q) >= 0 })
    items.forEach(function (c) {
      var b = el('button', state.selected === c.file ? 'on' : '')
      b.appendChild(el('span', 'name mono', c.file))
      b.appendChild(tierBadge(c.tier))
      b.onclick = function () { state.selected = c.file; renderComponents() }
      list.appendChild(b)
    })
    if (!items.length) list.appendChild(el('div', 'empty', '没有匹配的组件'))
    var cur = state.data.components.filter(function (c) { return c.file === state.selected })[0]
    renderDetail(cur || null)
  }

  function setTab(tab) {
    state.tab = tab
    $('overview').classList.toggle('hide', tab !== 'overview')
    $('components').classList.toggle('hide', tab !== 'components')
    $('tab-overview').className = tab === 'overview' ? 'on' : ''
    $('tab-components').className = tab === 'components' ? 'on' : ''
  }

  function boot() {
    theme()
    $('theme').onclick = toggleTheme
    $('tab-overview').onclick = function () { setTab('overview') }
    $('tab-components').onclick = function () { setTab('components') }
    $('cfilter').oninput = function () { state.cq = $('cfilter').value; renderComponents() }
    fetch('api/inspect.json').then(function (r) { return r.json() }).then(function (data) {
      state.data = data
      state.selected = data.components.length ? data.components[0].file : null
      renderChips(); renderOverview(); renderComponents(); setTab('overview')
    }).catch(function (err) {
      $('overview').appendChild(el('div', 'err', '加载检视数据失败：' + err))
    })
  }
  boot()
})()
`
