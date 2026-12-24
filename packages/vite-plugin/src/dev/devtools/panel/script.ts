export const PANEL_SCRIPT = String.raw`
(function () {
  var $ = function (id) { return document.getElementById(id) }
  var state = { data: null, tab: 'overview', selected: null, view: 'js', q: '', cq: '', expanded: {} }
  var TIER = { static: '静态 0 B JS', erased: '已擦除 0 B 运行时', runtime: '共享响应式运行时', unknown: '无法编译（未知）' }
  var TIER_SHORT = { static: '静态', erased: '已擦除', runtime: '运行时', unknown: '未知' }
  var KIND = { page: '页面', layout: '布局', component: '组件' }
  var toastTimer = null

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
  function tierBadge(tier, short) {
    var label = short ? TIER_SHORT[tier] : TIER[tier]
    return badge(tier === 'unknown' ? 'b-kind' : 'b-' + tier, label || tier)
  }

  function showToast(message, kind) {
    var box = $('toast')
    if (!box) return
    box.textContent = message
    box.className = 'toast ' + (kind || 'ok')
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(function () { box.className = 'toast hide' }, 3200)
  }

  function buildOpenTarget(file, line, col) {
    if (typeof file !== 'string' || !file || /[\x00-\x1f\x7f]/.test(file)) return null
    var norm = file.replace(/\\/g, '/')
    var isAbs = norm.charAt(0) === '/' || /^[A-Za-z]:\//.test(norm)
    if (!isAbs && norm.split('/').indexOf('..') >= 0) return null
    var root = (document.body.getAttribute('data-root') || '').replace(/\\/g, '/').replace(/\/+$/, '')
    var target = isAbs ? norm : (root ? root + '/' + norm.replace(/^\.\/+/, '') : norm)
    if (typeof line === 'number' && line > 0 && Math.floor(line) === line) {
      target += ':' + line
      if (typeof col === 'number' && col > 0 && Math.floor(col) === col) target += ':' + col
    }
    return target
  }

  function openInEditor(file, line, col) {
    var rawUrl = document.body.getAttribute('data-open-url') || '/__open-in-editor'
    var openUrl = rawUrl.charAt(0) === '/' && rawUrl.charAt(1) !== '/' ? rawUrl : '/__open-in-editor'
    var target = buildOpenTarget(file, line, col)
    if (!target) { showToast('无法打开编辑器：无效的文件路径', 'err'); return }
    var label = file + (line ? ':' + line + (col ? ':' + col : '') : '')
    fetch(openUrl + '?file=' + encodeURIComponent(target)).then(function (r) {
      if (!r.ok) { showToast('打开编辑器失败（HTTP ' + r.status + '）：' + label, 'err'); return }
      showToast('已请求在编辑器中打开 ' + label, 'ok')
    }).catch(function () {
      showToast('无法连接到开发服务器：' + label, 'err')
    })
  }

  function fileButton(label, file, line, col, titleText) {
    var b = el('button', 'file-link mono', label)
    b.type = 'button'
    b.title = titleText || ('在编辑器中打开 ' + file + (line ? ':' + line : ''))
    b.onclick = function (ev) { ev.stopPropagation(); openInEditor(file, line, col) }
    return b
  }

  function jumpToComponent(file) {
    state.selected = file
    state.cq = ''
    $('cfilter').value = ''
    renderComponents()
    setTab('components')
  }

  function compMap() {
    var map = {}
    state.data.components.forEach(function (c) { map[c.file] = c })
    return map
  }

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
      s.staticComponents + ' 静态 / ' + s.erasedComponents + ' 已擦除 / ' + s.runtimeComponents + ' 运行时' + (s.unknownComponents > 0 ? ' / ' + s.unknownComponents + ' 未知' : ''),
      '开发期估算'
    ].forEach(function (t) { box.appendChild(el('span', 'chip', t)) })
  }

  function renderReasonRow(file, r) {
    var p = el('div', 'reason')
    var loc = r.line ? ('L' + r.line + (r.column ? ':' + r.column : '')) : ''
    if (r.line) {
      p.appendChild(fileButton(loc, file, r.line, r.column))
      p.appendChild(document.createTextNode(' '))
    } else if (file) {
      p.appendChild(fileButton(file, file))
      p.appendChild(document.createTextNode(' '))
    }
    p.appendChild(badge('b-runtime', r.code + (r.inferred ? '（推断）' : '')))
    if (r.symbol) p.appendChild(el('code', '', r.symbol + ' '))
    p.appendChild(document.createTextNode(r.message))
    if (r.hint) p.appendChild(el('div', 'hint', r.hint))
    return p
  }

  function renderPageDetail(p, byFile) {
    var tr = el('tr', 'detail-row')
    var td = el('td')
    td.colSpan = 7
    var attrs = p.runtimeAttributions || []
    if (p.usesReactivityRuntime) {
      var box = el('div', 'attr-block')
      box.appendChild(el('div', 'attr-title', '共享响应式运行时归因链（Page → Layout / Component → 原因与行号）'))
      if (!attrs.length) {
        box.appendChild(el('div', 'hint', '当前页面引用了共享响应式运行时，但未能定位到具体子组件（请检查入口文件）。'))
      }
      attrs.forEach(function (a) {
        var chainRow = el('div', 'chain')
        a.chain.forEach(function (step, idx) {
          if (idx > 0) chainRow.appendChild(el('span', 'chain-sep', '→'))
          var node = el('span', 'chain-node')
          node.appendChild(badge('b-kind', KIND[step.kind] || step.kind))
          node.appendChild(fileButton(step.file, step.file))
          node.appendChild(tierBadge(step.tier, true))
          chainRow.appendChild(node)
        })
        if (byFile[a.file]) {
          var jump = el('button', 'mini-btn', '查看编译对比')
          jump.type = 'button'
          jump.onclick = function () { jumpToComponent(a.file) }
          chainRow.appendChild(jump)
        }
        box.appendChild(chainRow)
        if (a.reasons && a.reasons.length) {
          a.reasons.forEach(function (r) { box.appendChild(renderReasonRow(a.file, r)) })
        }
      })
      td.appendChild(box)
    } else {
      var okBox = el('div', 'attr-block')
      okBox.appendChild(el('div', 'attr-title', '运行时状态'))
      okBox.appendChild(document.createTextNode(
        p.isStatic
          ? '该页面未产出任何客户端 JS（0 B），也未加载共享响应式运行时。'
          : '该页面仅包含已擦除或直接 DOM 逻辑，未加载共享响应式运行时（0 B runtime）。'
      ))
      td.appendChild(okBox)
    }
    if (p.lazyComponents && p.lazyComponents.length) {
      var lazyBox = el('div', 'attr-block')
      lazyBox.appendChild(el('div', 'attr-title', '懒水合组件（首屏 0 preload · 首屏 JS ' + fmt(p.initialJsBytes) + ' + 懒加载 ' + fmt(p.lazyJsBytes) + '）'))
      var lazyList = el('div', 'used-list')
      p.lazyComponents.forEach(function (file) {
        var item = el('span', 'used-item')
        item.appendChild(fileButton(file, file))
        item.appendChild(badge('b-kind', '懒水合'))
        lazyList.appendChild(item)
      })
      lazyBox.appendChild(lazyList)
      td.appendChild(lazyBox)
    }
    var usedBox = el('div', 'attr-block')
    usedBox.appendChild(el('div', 'attr-title', '参与构建的 .vue 文件（点击文件名可在编辑器中打开）'))
    var usedList = el('div', 'used-list')
    ;(p.usedFiles || []).forEach(function (file) {
      var item = el('span', 'used-item')
      var comp = byFile[file]
      item.appendChild(fileButton(file, file))
      item.appendChild(tierBadge(comp ? comp.tier : 'unknown', true))
      if (comp) {
        var go = el('button', 'mini-btn', '分析')
        go.type = 'button'
        go.onclick = function () { jumpToComponent(file) }
        item.appendChild(go)
      }
      usedList.appendChild(item)
    })
    usedBox.appendChild(usedList)
    td.appendChild(usedBox)
    tr.appendChild(td)
    return tr
  }

  function ensureOverviewLayout() {
    var body = $('overview-body')
    if (body) return body
    var root = $('overview')
    root.textContent = ''
    var bar = el('div', 'toolbar')
    var input = el('input', 'filter')
    input.placeholder = '过滤路由或文件…'
    input.value = state.q
    input.oninput = function () { state.q = input.value; renderOverviewTable() }
    bar.appendChild(input)
    bar.appendChild(el('div', 'notice', '开发期估算：体积基于未打包内存编译，未经过生产 Rolldown 与 Lightning CSS 压缩；最终产物体积以 vite build 为准。'))
    root.appendChild(bar)
    body = el('div')
    body.id = 'overview-body'
    root.appendChild(body)
    return body
  }

  function renderOverviewTable() {
    var body = ensureOverviewLayout()
    body.textContent = ''
    var byFile = compMap()
    var table = el('table')
    var head = el('tr')
    ;['路由', '入口文件', 'HTML (估算)', 'CSS (估算)', 'JS (估算)', '标记', '归因'].forEach(function (h, i) {
      head.appendChild(el('th', i >= 2 && i <= 4 ? 'num' : '', h))
    })
    table.appendChild(head)
    var q = state.q.toLowerCase()
    state.data.pages.filter(function (p) {
      return !q || p.routePath.toLowerCase().indexOf(q) >= 0 || p.entryFile.toLowerCase().indexOf(q) >= 0
    }).forEach(function (p) {
      var tr = el('tr')
      var route = el('td'); route.appendChild(el('code', '', p.routePath)); tr.appendChild(route)
      var entry = el('td'); entry.appendChild(fileButton(p.entryFile, p.entryFile)); tr.appendChild(entry)
      tr.appendChild(el('td', 'num', fmt(p.htmlBytes)))
      tr.appendChild(el('td', 'num', fmt(p.cssBytes)))
      tr.appendChild(el('td', 'num', p.lazyJsBytes > 0 ? fmt(p.initialJsBytes) + ' (+' + fmt(p.lazyJsBytes) + ' 懒)' : fmt(p.jsBytes)))
      var tags = el('td')
      if (p.isStatic) tags.appendChild(badge('b-static', '0 B 静态'))
      if (p.usesReactivityRuntime) tags.appendChild(badge('b-runtime', '共享运行时'))
      if (!p.isStatic && !p.usesReactivityRuntime) tags.appendChild(badge('b-erased', '已擦除'))
      if (p.lazyJsBytes > 0) tags.appendChild(badge('b-kind', '懒水合 ' + (p.lazyComponents ? p.lazyComponents.length : 0)))
      tr.appendChild(tags)
      var action = el('td')
      var open = !!state.expanded[p.routePath]
      var attrCount = (p.runtimeAttributions || []).length
      var label = p.usesReactivityRuntime
        ? ((open ? '收起' : '展开') + '（' + (attrCount || 1) + ' 条链）')
        : ((open ? '收起' : '详情') + '（' + (p.usedFiles || []).length + ' 文件）')
      var tgl = el('button', 'mini-btn', label)
      tgl.type = 'button'
      tgl.onclick = function () { state.expanded[p.routePath] = !open; renderOverviewTable() }
      action.appendChild(tgl)
      tr.appendChild(action)
      table.appendChild(tr)
      if (open) table.appendChild(renderPageDetail(p, byFile))
    })
    body.appendChild(table)
    if (!state.data.pages.length) body.appendChild(el('div', 'empty', '没有发现页面'))
  }

  function renderOverview() {
    renderOverviewTable()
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
    var h = el('h2')
    h.appendChild(fileButton(c.file, c.file))
    var openBtn = el('button', 'mini-btn', '在编辑器中打开')
    openBtn.type = 'button'
    openBtn.onclick = function () { openInEditor(c.file) }
    h.appendChild(openBtn)
    head.appendChild(h)
    head.appendChild(tierBadge(c.tier)); head.appendChild(badge('b-kind', c.kind))
    head.appendChild(el('span', 'chip', '开发估算：HTML ' + fmt(c.htmlBytes) + ' · JS ' + fmt(c.jsBytes) + ' · CSS ' + fmt(c.cssBytes)))
    box.appendChild(head)
    if (c.compileError) box.appendChild(el('div', 'err', '独立编译失败：' + c.compileError))

    var check = el('div', 'card')
    check.appendChild(el('h2', '', '擦除清单'))
    var ul = el('ul')
    if (c.tier === 'static') {
      ul.appendChild(el('li', '', c.jsBytes > 0
        ? '组件自身没有客户端状态或浏览器逻辑，仅包含子组件启动代码（开发估算 ' + fmt(c.jsBytes) + '）。'
        : '没有产出客户端 JS：0 B。'))
    }
    if (c.tier === 'erased') {
      ul.appendChild(el('li', '', '响应式状态已在编译期证明为局部标量并擦除，不加载共享运行时。'))
      c.erasedBindings.forEach(function (b) {
        var li = el('li', 'mono')
        li.appendChild(document.createTextNode(b.kind + ' ' + b.symbol + ' → '))
        li.appendChild(fileButton('L' + b.line, c.file, b.line))
        li.appendChild(document.createTextNode('（已擦除）'))
        ul.appendChild(li)
      })
    }
    if (c.tier === 'runtime') {
      ul.appendChild(el('li', '', '需要 @vue-static-template/core/reactivity，点击行号可在编辑器中定位：'))
    }
    check.appendChild(ul)
    var hl = {}
    c.reasons.forEach(function (r) {
      if (r.line) hl[r.line] = true
      check.appendChild(renderReasonRow(c.file, r))
    })
    box.appendChild(check)

    var cols = el('div', 'cols')
    var left = el('div', 'pane')
    left.appendChild(el('h3', '', '源码 .vue'))
    left.appendChild(codeBlock(c.source, hl))
    var right = el('div', 'pane')
    var tabs = el('h3')
    tabs.appendChild(document.createTextNode('编译产物（未打包估算）'))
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
