// ============================================================
// app.js —— 页面互动脚本（构建时由 build.mjs 内联进 index.html）
// 模块：深色模式 / 名词卡片 / 数字挖空 / 简答折叠 / 计算器 / 互动刷题
// 依赖：window.QUIZ（build.mjs 注入的题库数据）
// ============================================================
'use strict';

/* ---------- 小工具 ---------- */
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fmt(n, d) {
  var f = Math.round(n * Math.pow(10, d)) / Math.pow(10, d);
  return String(f);
}
function store(k, v) {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) { return null; }
}

/* ---------- 深色模式 ---------- */
function toggleTheme() {
  var el = document.documentElement;
  var dark = el.getAttribute('data-theme') === 'dark';
  if (dark) {
    el.removeAttribute('data-theme');
    try { localStorage.setItem('jnj-theme', ''); } catch (e) {}
  } else {
    el.setAttribute('data-theme', 'dark');
    try { localStorage.setItem('jnj-theme', 'dark'); } catch (e) {}
  }
}
try { if (localStorage.getItem('jnj-theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); } catch (e) {}

/* ---------- 锚点跳转按钮（data-go="元素id"） ---------- */
document.querySelectorAll('[data-go]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var el = document.getElementById(btn.getAttribute('data-go'));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

/* ---------- 名词卡片：点击翻转，支持关键字筛选 ---------- */
(function () {
  var grid = document.getElementById('fcGrid');
  if (grid) {
    grid.addEventListener('click', function (e) {
      var c = e.target.closest('.fc');
      if (c) c.classList.toggle('open');
    });
  }
  var box = document.getElementById('fcSearch');
  if (box && grid) {
    box.addEventListener('input', function () {
      var k = box.value.trim().toLowerCase();
      grid.querySelectorAll('.fc').forEach(function (c) {
        var key = (c.getAttribute('data-k') || '').toLowerCase();
        c.style.display = (!k || key.indexOf(k) >= 0) ? '' : 'none';
      });
    });
  }
})();

/* ---------- 数字速记：点击挖空 显示/隐藏 ---------- */
document.querySelectorAll('.cloze').forEach(function (el) {
  el.addEventListener('click', function () { el.classList.toggle('show'); });
});

/* ---------- 简答题：逐题折叠 + 全部展开/收起 ---------- */
document.querySelectorAll('.qa-item .qa-q').forEach(function (btn) {
  btn.addEventListener('click', function () { btn.parentElement.classList.toggle('open'); });
});
document.querySelectorAll('[data-qa]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var open = btn.getAttribute('data-qa') === 'open';
    document.querySelectorAll('.qa-item').forEach(function (it) { it.classList.toggle('open', open); });
  });
});

/* ---------- 计算题模板：两台计算器（输入即算，分步演示） ---------- */
(function () {
  function val(id) {
    var el = document.getElementById(id);
    return el ? (parseFloat(el.value) || 0) : 0;
  }
  function uf() {
    var box = document.getElementById('ufSteps');
    if (!box) return;
    var u = val('ufUrea'), r = val('ufRatio'), c = val('ufConc');
    var molU = u / 60, molF = molU * r, pure = molF * 30, sol = c > 0 ? pure / (c / 100) : 0;
    box.innerHTML =
      '<div>① 尿素 n = ' + fmt(u, 2) + ' ÷ 60 = <b>' + fmt(molU, 3) + '</b> kmol　（60 = 尿素摩尔质量 g/mol）</div>' +
      '<div>② 甲醛 n = ' + fmt(molU, 3) + ' × ' + fmt(r, 2) + ' = <b>' + fmt(molF, 3) + '</b> kmol → 质量 = ×30 = <b>' + fmt(pure, 2) + '</b> kg　（30 = 甲醛摩尔质量 g/mol）</div>' +
      '<div>③ 溶液质量 = ' + fmt(pure, 2) + ' ÷ ' + fmt(c, 1) + '% = <b>' + fmt(sol, 2) + '</b> kg</div>';
  }
  function pu() {
    var box = document.getElementById('puSteps');
    if (!box) return;
    var a = val('puA'), oh = val('puOh'), r = val('puRatio'), nco = val('puNco');
    var eq = a * (oh / 100) / 17.0, need = eq * r, ng = need * 42, b = nco > 0 ? ng / (nco / 100) : 0;
    box.innerHTML =
      '<div>① OH 当量 = ' + fmt(a, 0) + ' × ' + fmt(oh, 2) + '% ÷ 17.0 = <b>' + fmt(eq, 4) + '</b> eq　（17.0 = OH 当量 g/eq）</div>' +
      '<div>② 需 NCO = ' + fmt(eq, 4) + ' × ' + fmt(r, 2) + ' = <b>' + fmt(need, 4) + '</b> eq → 质量 = ×42 = <b>' + fmt(ng, 2) + '</b> g　（42 = NCO 当量 g/eq）</div>' +
      '<div>③ B 用量 = ' + fmt(ng, 2) + ' ÷ ' + fmt(nco, 1) + '% = <b>' + fmt(b, 2) + '</b> g（每 ' + fmt(a, 0) + 'g A 组分）</div>';
  }
  ['ufUrea', 'ufRatio', 'ufConc'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('input', uf);
  });
  ['puA', 'puOh', 'puRatio', 'puNco'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('input', pu);
  });
  uf();
  pu();
})();

/* ---------- 全部展开/收起答案（details） ---------- */
function setAll(open) {
  document.querySelectorAll('details').forEach(function (d) { d.open = open; });
}

/* ============================================================
   互动刷题
   - 填空：逐空输入、自动判分（答案别名自动兼容）
   - 判断：√/× 即时反馈 + 解析
   - 名词/问答/计算：先自查，再对照参考答案，自评会/不会
   - 进度、错题、标记保存在 localStorage
   ============================================================ */
(function () {
  var root = document.getElementById('quizApp');
  if (!root || !window.QUIZ) return;

  var RES_KEY = 'jnj-quiz-results-v1';
  var CFG_KEY = 'jnj-quiz-cfg-v1';
  var TYPES = [['fill', '填空'], ['judge', '判断'], ['term', '名词'], ['qa', '问答'], ['calc', '计算']];
  var TNAME = { fill: '填空', judge: '判断', term: '名词', qa: '问答', calc: '计算' };
  var decks = window.QUIZ.decks;
  var RES = store(RES_KEY) || {};
  var S = { deck: {}, type: {}, shuffle: false, onlyStar: false, onlyWrong: false, list: [], idx: 0 };

  decks.forEach(function (d) { S.deck[d.id] = true; });
  TYPES.forEach(function (t) { S.type[t[0]] = true; });
  var cfg = store(CFG_KEY);
  if (cfg) {
    if (cfg.deck) decks.forEach(function (d) { S.deck[d.id] = cfg.deck[d.id] !== false; });
    if (cfg.type) TYPES.forEach(function (t) { S.type[t[0]] = cfg.type[t[0]] !== false; });
    S.shuffle = !!cfg.shuffle;
  }
  function saveRes() { store(RES_KEY, RES); }
  function saveCfg() { store(CFG_KEY, { deck: S.deck, type: S.type, shuffle: S.shuffle }); }

  // 答案判定：全半角/空格/标点归一 + 别名 + 包含/前缀容错
  function norm(s) { return String(s).toLowerCase().replace(/[\s，,。.、]+/g, '').replace(/％/g, '%'); }
  function blankOk(user, b) {
    var u = norm(user);
    if (!u) return false;
    var vs = (b.vs && b.vs.length ? b.vs : [b.a]).map(norm);
    if (vs.indexOf(u) >= 0) return true;
    var main = norm(String(b.a).replace(/（[^）]*）/g, ''));
    if (u.length >= 2 && main.indexOf(u) >= 0) return true;
    if (u.length >= 2 && vs.some(function (v) { return v.indexOf(u) === 0; })) return true;
    return false;
  }

  function rebuild() {
    var base = [];
    decks.forEach(function (d) {
      if (!S.deck[d.id]) return;
      d.questions.forEach(function (q) { if (S.type[q.type]) base.push(q); });
    });
    if (S.onlyStar) base = base.filter(function (q) { var r = RES[q.id]; return r && r.star; });
    if (S.onlyWrong) base = base.filter(function (q) { var r = RES[q.id]; return r && r.st === 'wrong'; });
    if (S.shuffle) {
      for (var i = base.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = base[i]; base[i] = base[j]; base[j] = t;
      }
    }
    S.list = base;
    if (S.idx >= S.list.length) S.idx = Math.max(0, S.list.length - 1);
    render();
  }

  function render() {
    var total = S.list.length, done = 0, right = 0;
    S.list.forEach(function (q) {
      var r = RES[q.id];
      if (r && r.st) { done++; if (r.st === 'right') right++; }
    });
    var pct = total ? Math.round(done / total * 100) : 0;
    var deckChips = decks.map(function (d) {
      var r = 0;
      d.questions.forEach(function (q) { var x = RES[q.id]; if (x && x.st === 'right') r++; });
      return '<button class="tchip' + (S.deck[d.id] ? ' on' : '') + '" data-deck="' + d.id + '">' + esc(d.title) + ' ' + r + '/' + d.questions.length + '</button>';
    }).join('');
    var typeChips = TYPES.map(function (t) {
      var c = 0;
      decks.forEach(function (d) {
        if (!S.deck[d.id]) return;
        d.questions.forEach(function (q) { if (q.type === t[0]) c++; });
      });
      return '<button class="tchip' + (S.type[t[0]] ? ' on' : '') + '" data-type="' + t[0] + '">' + t[1] + ' ' + c + '</button>';
    }).join('');
    var bar = '<div class="quiz-bar">' +
      '<button class="tchip' + (S.shuffle ? ' on' : '') + '" data-act="shuffle">🔀 随机</button>' +
      '<button class="tchip' + (S.onlyStar ? ' on' : '') + '" data-act="starF">★ 只看标记</button>' +
      '<button class="tchip' + (S.onlyWrong ? ' on' : '') + '" data-act="wrongF">✗ 只看错题</button>' +
      '<button class="tchip" data-act="reset">🗑 清空进度</button>' +
      '<span class="pbar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="qstat">答对 <b>' + right + '</b> · 已答 ' + done + ' / 共 ' + total + '</span></div>';
    var card = total
      ? '<div class="q-card" id="qCard">' + cardHtml(S.list[S.idx]) + '</div>' +
        '<div class="q-nav"><button class="ghost" data-act="prev">← 上一题</button><span class="q-pos">第 ' + (S.idx + 1) + ' / ' + total + ' 题</span><span class="spacer"></span><button data-act="next">下一题 →</button></div>'
      : '<div class="q-card"><p class="q-empty">当前筛选下没有题目——点上方标签重新选择题库 / 题型。</p></div>';
    root.innerHTML = '<div class="quiz-toolbar">' + deckChips + typeChips + '</div>' + bar + card;
  }

  function cardHtml(q) {
    var r = RES[q.id] || {};
    var head = '<div class="q-meta">' +
      '<span class="q-tag">' + esc(q.deckTitle) + '</span><span class="q-tag">' + TNAME[q.type] + '</span>';
    if (r.st) head += '<span class="q-tag st-' + r.st + '">' + (r.st === 'right' ? '✓ 答对' : (r.st === 'wrong' ? '✗ 答错' : '👁 已看答案')) + '</span>';
    head += '<button class="q-star' + (r.star ? ' on' : '') + '" data-act="starq" title="标记/取消标记">' + (r.star ? '★' : '☆') + '</button></div>';
    var body = '';
    if (q.type === 'fill') body = fillHtml(q, r);
    else if (q.type === 'judge') body = judgeHtml(q, r);
    else if (q.type === 'term') body = termHtml(q, r);
    else if (q.type === 'qa') body = qaHtml(q, r);
    else body = calcHtml(q, r);
    if (r.st && r.st !== 'right') body += '<div class="q-btns"><button class="ghost" data-act="retry">↺ 再试一次</button></div>';
    return head + body;
  }

  function fillHtml(q, r) {
    var parts = String(q.text).split(/_{2,}/);
    var marked = r.oks && r.oks.length === (q.blanks || []).length;
    var html = '<div class="q-text">';
    for (var i = 0; i < parts.length; i++) {
      html += esc(parts[i]);
      if (i < parts.length - 1) {
        var w = 10;
        if (q.blanks[i]) w = Math.max(6, Math.min(22, q.blanks[i].a.length * 2));
        var v = (r.inputs && r.inputs[i]) ? esc(r.inputs[i]) : '';
        var cls = 'fill-in' + (marked ? (r.oks[i] ? ' ok' : ' bad') : '');
        html += '<input class="' + cls + '" data-i="' + i + '" style="width:' + w + 'ch" value="' + v + '" ' + (r.done ? 'disabled' : '') + ' autocomplete="off">';
      }
    }
    html += '</div>';
    if (r.done) {
      html += '<div class="fill-keys">';
      (q.blanks || []).forEach(function (b, i) {
        var ok = marked && r.oks[i];
        var icon = marked ? (ok ? '✓' : '✗') : '—';
        var cls = marked ? (ok ? 'fk-ok' : 'fk-bad') : 'fk-ans';
        html += '<span><i class="' + cls + '">' + icon + '</i> 空' + (i + 1) + '：<b class="fk-ans">' + esc(b ? b.a : '—') + '</b></span>';
      });
      html += '</div>';
    }
    if (!r.done) html += '<div class="q-btns"><button data-act="fillCheck">检查答案</button><button class="ghost" data-act="fillPeek">直接看答案</button></div>';
    return html;
  }

  function judgeHtml(q, r) {
    var html = '<div class="q-text">' + esc(q.num + '. ' + q.text) + '</div>';
    if (!r.done) {
      html += '<div class="q-btns"><button data-act="judge" data-v="1">√ 正确</button><button class="no" data-act="judge" data-v="0">× 错误</button></div>';
    } else {
      var good = r.val === q.val;
      html += '<div class="q-note ' + (good ? 'good' : 'badq') + '">' + (good ? '✓ 回答正确' : '✗ 回答错误') +
        '　正确答案：<b>' + (q.val ? '√ 正确' : '× 错误') + '</b>' + (q.note ? '<br>解析：' + esc(q.note) : '') + '</div>';
    }
    return html;
  }

  function termHtml(q, r) {
    var html = '<div class="q-text"><b>' + esc(q.num + '. ' + q.term) + '</b><span class="q-hint">　— 先自己回忆定义，再对答案</span></div>';
    if (!r.reveal) html += '<div class="q-btns"><button class="ghost" data-act="reveal">显示参考定义</button></div>';
    else {
      html += '<div class="q-pts">' + esc(q.def) + '</div>';
      if (!r.done) html += '<div class="q-btns"><button class="ok" data-act="grade" data-v="1">✓ 记住了</button><button class="no" data-act="grade" data-v="0">✗ 没记住</button></div>';
    }
    return html;
  }

  function qaHtml(q, r) {
    var html = '<div class="q-text">' + esc(q.num + '. ' + q.text) + '</div>';
    if (!r.reveal) html += '<div class="q-btns"><button class="ghost" data-act="reveal">显示答题要点</button></div>';
    else {
      html += '<div class="q-pts">' + esc(q.points) + '</div>';
      if (!r.done) html += '<div class="q-btns"><button class="ok" data-act="grade" data-v="1">✓ 答到了要点</button><button class="no" data-act="grade" data-v="0">✗ 缺要点</button></div>';
    }
    return html;
  }

  function calcHtml(q, r) {
    var isUF = String(q.text).indexOf('甲醛') >= 0;
    var anchor = isUF ? '#calc-uf' : '#calc-pu';
    var html = '<div class="q-text">' + esc(q.num + '. ' + q.text) + '</div>';
    if (!r.reveal) {
      html += '<div class="q-btns"><button class="ghost" data-act="reveal">显示解题过程</button><a class="tchip" href="' + anchor + '">🧮 打开计算器</a></div>';
    } else {
      html += '<div class="q-pts">' + esc(q.steps) + '</div>';
      if (!r.done) html += '<div class="q-btns"><a class="tchip" href="' + anchor + '">🧮 对照计算器</a><button class="ok" data-act="grade" data-v="1">✓ 会做</button><button class="no" data-act="grade" data-v="0">✗ 不会</button></div>';
    }
    return html;
  }

  function checkFill(q) {
    var r = RES[q.id] = RES[q.id] || {};
    var inputs = [].slice.call(document.querySelectorAll('#qCard .fill-in'));
    r.inputs = inputs.map(function (el) { return el.value; });
    r.oks = q.blanks.map(function (b, i) { return blankOk(r.inputs[i], b); });
    r.done = 1;
    r.reveal = 1;
    r.st = (r.oks.length > 0 && r.oks.every(Boolean)) ? 'right' : 'wrong';
    saveRes();
    render();
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act],[data-deck],[data-type]');
    if (!t) return;
    if (t.hasAttribute('data-deck')) {
      var id = t.getAttribute('data-deck');
      S.deck[id] = !S.deck[id];
      saveCfg();
      rebuild();
      return;
    }
    if (t.hasAttribute('data-type')) {
      var ty = t.getAttribute('data-type');
      S.type[ty] = !S.type[ty];
      saveCfg();
      rebuild();
      return;
    }
    var act = t.getAttribute('data-act');
    if (act === 'shuffle') { S.shuffle = !S.shuffle; saveCfg(); rebuild(); return; }
    if (act === 'starF') { S.onlyStar = !S.onlyStar; rebuild(); return; }
    if (act === 'wrongF') { S.onlyWrong = !S.onlyWrong; rebuild(); return; }
    if (act === 'reset') { if (confirm('确定清空全部作答记录吗？')) { RES = {}; saveRes(); rebuild(); } return; }
    var q = S.list[S.idx];
    if (!q) return;
    if (act === 'prev') { S.idx = (S.idx - 1 + S.list.length) % S.list.length; render(); return; }
    if (act === 'next') { S.idx = (S.idx + 1) % S.list.length; render(); return; }
    if (act === 'starq') {
      var r0 = RES[q.id] = RES[q.id] || {};
      r0.star = !r0.star;
      if (!r0.star && !r0.st && !r0.reveal) delete RES[q.id];
      saveRes();
      render();
      return;
    }
    if (act === 'fillCheck') { checkFill(q); return; }
    if (act === 'fillPeek') { var r1 = RES[q.id] = RES[q.id] || {}; r1.done = 1; r1.reveal = 1; r1.st = 'peek'; saveRes(); render(); return; }
    if (act === 'judge') {
      var v = t.getAttribute('data-v') === '1';
      var r2 = RES[q.id] = RES[q.id] || {};
      r2.val = v; r2.done = 1; r2.reveal = 1;
      r2.st = (v === q.val) ? 'right' : 'wrong';
      saveRes();
      render();
      return;
    }
    if (act === 'reveal') { var r3 = RES[q.id] = RES[q.id] || {}; r3.reveal = 1; saveRes(); render(); return; }
    if (act === 'grade') {
      var g = t.getAttribute('data-v') === '1';
      var r4 = RES[q.id] = RES[q.id] || {};
      r4.done = 1; r4.reveal = 1;
      r4.st = g ? 'right' : 'wrong';
      saveRes();
      render();
      return;
    }
    if (act === 'retry') { delete RES[q.id]; saveRes(); render(); return; }
  });

  root.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('fill-in')) {
      e.preventDefault();
      var q = S.list[S.idx];
      if (q && q.type === 'fill' && !(RES[q.id] && RES[q.id].done)) checkFill(q);
    }
  });

  rebuild();
})();
