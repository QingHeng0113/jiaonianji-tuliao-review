// ============================================================
// build.mjs —— 把 Markdown 复习资料构建成「单文件互动网页」
// ------------------------------------------------------------
// 流程：
//   1. 读取 复习提纲.md / 模拟卷补充.md / 示例题.md / app.js
//   2. parse.mjs 解析出：名词、数字、简答、各套模拟卷题库
//   3. 逐节渲染：名词=卡片、关键数字=挖空自测、易考简答=折叠、
//      计算题模板=公式+交互计算器、模拟卷=原文+答案折叠
//   4. 生成刷题数据 window.QUIZ，连同 app.js 内联进页面
//   5. 写出 index.html（单文件，直接部署 GitHub Pages）
// 用法：npm install && npm run build
// ============================================================
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'fs';
import { marked } from 'marked';
import { toLines, plain, parseTermList, parseNumberTips, parseQAList, parseExam } from './parse.mjs';

const NL = String.fromCharCode(10);   // 换行符（避免在源码里写转义）
const BS = String.fromCharCode(92);   // 反斜杠（用于 JSON 里 </ 的安全转义）

/* ---------- 1. 读取源文件 ---------- */
const outlineSrc = ['../胶黏剂与涂料第2版_复习提纲.md', '复习提纲.md'].find(existsSync);
if (!outlineSrc) { console.error('找不到 复习提纲.md'); process.exit(1); }
const outlineMd = readFileSync(outlineSrc, 'utf8');
if (outlineSrc !== '复习提纲.md') copyFileSync(outlineSrc, '复习提纲.md');
const extraMd = readFileSync('模拟卷补充.md', 'utf8');
const sampleMd = readFileSync('示例题.md', 'utf8');
const appSrc = readFileSync('app.js', 'utf8');

/* ---------- 2. 解析共用数据 ---------- */
const terms = parseTermList(outlineMd);
const numberTips = parseNumberTips(outlineMd);
const qaList = parseQAList(outlineMd);

/* ---------- 3. 小工具 ---------- */
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// 把 "a**b**c" 切成 [{t:'a',b:false},{t:'b',b:true},{t:'c',b:false}]
function boldSplit(raw) {
  const parts = [];
  let rest = String(raw);
  while (true) {
    const a = rest.indexOf('**');
    if (a < 0) { if (rest) parts.push({ t: rest, b: false }); break; }
    if (a > 0) parts.push({ t: rest.slice(0, a), b: false });
    const b = rest.indexOf('**', a + 2);
    if (b < 0) { parts.push({ t: rest.slice(a), b: false }); break; }
    parts.push({ t: rest.slice(a + 2, b), b: true });
    rest = rest.slice(b + 2);
  }
  return parts;
}
// 填空答案 → 可接受别名列表（括号里的内容视为别名/补充说明）
function variantsOf(ans) {
  const out = new Set([ans]);
  const main = String(ans).replace(/（[^）]*）/g, '').trim();
  if (main) out.add(main);
  const groups = String(ans).match(/（([^）]*)）/g) || [];
  groups.forEach(g => {
    const inner = g.slice(1, -1);
    inner.split(/[、/|，,]/).forEach(x => {
      x = x.replace(/^(或|或者|即|又名|写)/, '').trim();
      if (x) out.add(x);
    });
  });
  return Array.from(out);
}
// 把"参考答案与评分要点"标题之后的内容折进 <details>
function wrapAnswers(html) {
  const phrase = '参考答案与评分要点';
  let out = ''; let pos = 0;
  while (true) {
    const idx = html.indexOf(phrase, pos);
    if (idx < 0) { out += html.slice(pos); break; }
    const h3start = html.lastIndexOf('<h3', idx);
    const h3end = html.indexOf('</h3>', idx);
    if (h3start < pos || h3start < 0 || h3end < 0) { out += html.slice(pos, idx + phrase.length); pos = idx + phrase.length; continue; }
    const h3close = h3end + 5;
    let next = html.indexOf('<h2', h3close);
    if (next < 0) next = html.length;
    out += html.slice(pos, h3start);
    out += '<details class="answer"><summary>参考答案与评分要点（点击展开/收起）</summary>';
    out += html.slice(h3close, next);
    out += '</details>';
    pos = next;
  }
  return out;
}

/* ---------- 4. 互动组件 ---------- */
// 名词解释 → 翻转卡片（可关键字筛选）
function flashcards() {
  let h = '<div class="fc-tools"><input id="fcSearch" class="fc-search" type="search" placeholder="输入关键字筛选名词…"></div><div class="fc-grid" id="fcGrid">';
  terms.forEach(t => {
    h += '<div class="fc" data-k="' + esc(t.term + ' ' + t.def) + '">' +
      '<div class="fc-head"><span class="fc-num">' + t.num + '</span><span class="fc-term">' + esc(t.term) + '</span></div>' +
      '<div class="fc-def">' + esc(plain(t.def)) + '</div>' +
      '<div class="fc-tip">点击卡片 → 显示/隐藏释义</div></div>';
  });
  return h + '</div>';
}
// 关键数字 → 挖空自测（**粗体** 是被遮住的答案）
function clozeList() {
  let h = '<p class="comp-hint">点每一条 → 显示/隐藏答案，先自己回忆再对。</p>';
  numberTips.forEach(raw => {
    let inner = '';
    boldSplit(raw).forEach(p => {
      inner += p.b ? '<span class="hole">' + esc(p.t) + '</span>' : esc(p.t);
    });
    h += '<div class="cloze" tabindex="0"><span class="cloze-text">' + inner + '</span><span class="cloze-tip">点击 显示/隐藏</span></div>';
  });
  return h;
}
// 易考简答 → 逐题折叠
function qaAccordion() {
  let h = '<div class="qa-tools"><button class="tchip" data-qa="open">全部展开</button><button class="tchip" data-qa="close">全部收起</button></div><div class="qa-list">';
  qaList.forEach(it => {
    h += '<div class="qa-item"><button class="qa-q"><span class="qa-num">' + it.num + '</span><span class="qa-qt">' + esc(it.q) + '</span><i class="qa-arrow">▾</i></button>' +
      '<div class="qa-a"><p>' + esc(plain(it.a)) + '</p></div></div>';
  });
  return h + '</div>';
}
// 计算题模板 → 公式卡片 + 两台交互计算器（数字随改随算）
function calcWidgets() {
  return '<div class="calc-card" id="calc-uf">' +
    '<h3>🧮 计算器①｜脲醛（UF）摩尔比 → 投料量</h3>' +
    '<p class="calc-formula"><b>公式</b>：纯甲醛(kg) = 尿素(kg) × F/U × 30 ÷ 60　→　溶液(kg) = 纯甲醛 ÷ 浓度%</p>' +
    '<div class="calc-grid">' +
    '<label>尿素质量 <input id="ufUrea" type="number" min="0" step="1" value="100"> kg</label>' +
    '<label>F/U 摩尔比 <input id="ufRatio" type="number" min="0" step="0.05" value="1.4"></label>' +
    '<label>甲醛溶液浓度 <input id="ufConc" type="number" min="1" max="100" step="0.5" value="37"> %</label>' +
    '</div><div class="calc-steps" id="ufSteps"></div></div>' +
    '<div class="calc-card" id="calc-pu">' +
    '<h3>🧮 计算器②｜双组分 PU 漆 NCO/OH 配比</h3>' +
    '<p class="calc-formula"><b>公式</b>：OH当量 = A质量 × OH% ÷ 17.0　→　需NCO(g) = OH当量 × 配比 × 42　→　B用量 = 需NCO ÷ B的NCO%</p>' +
    '<div class="calc-grid">' +
    '<label>A组分质量 <input id="puA" type="number" min="0" step="1" value="100"> g</label>' +
    '<label>A组分 OH% <input id="puOh" type="number" min="0" step="0.1" value="2.1"> %</label>' +
    '<label>NCO/OH 配比 <input id="puRatio" type="number" min="0" step="0.01" value="1.05"></label>' +
    '<label>B组分 NCO% <input id="puNco" type="number" min="1" max="100" step="0.1" value="31.8"> %</label>' +
    '</div><div class="calc-steps" id="puSteps"></div></div>';
}

/* ---------- 5. 分节渲染 ---------- */
// 按 "# / ##" 切段，逐段交给 handler；### 及以下留在段内
function walkSegments(md, handler) {
  const lines = toLines(md);
  const parts = [];
  let head = null, buf = [];
  const flush = () => { const html = handler(head, buf.join(NL)); if (html) parts.push(html); buf = []; };
  for (const l of lines) {
    if (/^#{1,2} /.test(l)) { flush(); head = l; }
    else buf.push(l);
  }
  flush();
  return parts.join('');
}

const OUTLINE_IDS = [
  ['0. 优先级与分值策略', 'nav-priority'],
  ['课件总复习大纲对照清单', 'nav-syllabus'],
  ['第1篇 胶黏剂', 'nav-adhesive'],
  ['第2篇 涂料', 'nav-coating'],
  ['六、范围外速查', 'nav-extra']
];
function matchOutlineId(t) {
  for (const kv of OUTLINE_IDS) { if (t === kv[0] || t.startsWith(kv[0])) return kv[1]; }
  return '';
}

let exam1 = null;   // 卷一题库在渲染"五、模拟卷"节时顺带解析
function outlineHandler(head, body) {
  if (!head) return body.trim() ? marked.parse(body, { gfm: true }) : '';
  const lvl = head.startsWith('## ') ? 'h2' : 'h1';
  const t = plain(head.replace(/^#+ */, '')).trim();
  const id = matchOutlineId(t);
  const headTag = '<' + lvl + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '</' + lvl + '>';
  if (t.startsWith('一、高频名词解释')) return '<h2 id="nav-terms">' + esc(t) + '</h2>' + flashcards();
  if (t.startsWith('二、易考简答')) return '<h2 id="nav-qa">' + esc(t) + '</h2>' + qaAccordion();
  if (t.startsWith('三、关键数字速记')) return '<h2 id="nav-numbers">' + esc(t) + '</h2>' + clozeList();
  if (t.startsWith('四、计算题模板')) return '<h2 id="nav-calc">' + esc(t) + '</h2>' + marked.parse(body, { gfm: true }) + calcWidgets();
  if (t.startsWith('五、模拟卷')) {
    exam1 = parseExam(head + NL + body, { termList: terms });
    return '<h2 id="nav-exam">' + esc(t) + '</h2>' + wrapAnswers(marked.parse(body, { gfm: true }));
  }
  return headTag + marked.parse(body, { gfm: true });
}
const outlineHtml = walkSegments(outlineMd, outlineHandler);

const extraExams = [];
function extraHandler(head, body) {
  if (!head) return body.trim() ? marked.parse(body, { gfm: true }) : '';
  const t = plain(head.replace(/^#+ */, '')).trim();
  const m = t.match(/^模拟卷([二三四])/);
  if (m) {
    const id = { '二': 'exam2', '三': 'exam3', '四': 'exam4' }[m[1]];
    const d = t.match(/（(.*)）$/);
    extraExams.push({ id: id, title: '模拟卷' + m[1], desc: d ? d[1] : '', exam: parseExam(head + NL + body) });
    return '<h2 id="' + id + '">' + esc(t) + '</h2>' + wrapAnswers(marked.parse(body, { gfm: true }));
  }
  return marked.parse(head + NL + body, { gfm: true });
}
const extraHtml = walkSegments(extraMd, extraHandler);

// 示例题：正文（标记前）渲染进页面；标记后是题库，只解析不渲染
const sLines = toLines(sampleMd);
const markerIdx = sLines.findIndex(l => l.indexOf('<!-- BUILD:QUIZ -->') >= 0);
const sampleA = (markerIdx < 0 ? sLines : sLines.slice(0, markerIdx)).join(NL);
const sampleQuizMd = markerIdx < 0 ? '' : sLines.slice(markerIdx + 1).join(NL);
let sampleHtml = sampleA.trim() ? marked.parse(sampleA, { gfm: true }) : '';
sampleHtml = sampleHtml.replace('<h1>', '<h1 id="nav-sample">');
const sampleExam = sampleQuizMd.trim() ? parseExam(sampleQuizMd, { termList: terms }) : null;

/* ---------- 5.5 冲刺模块（分题型押题 + 考前卷） ---------- */
const sprintMd = readFileSync('冲刺预测.md', 'utf8');
const SPRINT_SECTIONS = {
  '冲刺·填空题专项': { id: 'sprint-fill', title: '冲刺·填空' },
  '冲刺·判断题专项': { id: 'sprint-judge', title: '冲刺·判断' },
  '冲刺·名词解释专项': { id: 'sprint-term', title: '冲刺·名词' },
  '冲刺·问答题专项': { id: 'sprint-qa', title: '冲刺·问答' },
  '冲刺·计算题专项': { id: 'sprint-calc', title: '冲刺·计算' },
  '冲刺押题卷（考前最后一卷）': { id: 'sprint-paper', title: '冲刺押题卷' }
};
const sprintDecks = [];
function sprintHandler(head, body) {
  if (!head) return body.trim() ? marked.parse(body, { gfm: true }) : '';
  const t = plain(head.replace(/^#+ */, '')).trim();
  const cfg = SPRINT_SECTIONS[t];
  if (cfg) {
    sprintDecks.push({ id: cfg.id, title: cfg.title, exam: parseExam(head + NL + body, { termList: terms }) });
    return '<h2 id="' + cfg.id + '">' + esc(t) + '</h2>' + wrapAnswers(marked.parse(body, { gfm: true }));
  }
  return marked.parse(head + NL + body, { gfm: true });
}
let sprintHtml = walkSegments(sprintMd, sprintHandler);
sprintHtml = sprintHtml.replace('<h1>', '<h1 id="nav-sprint">');

/* ---------- 6. 组装刷题题库 ---------- */
function deckQuestions(deckId, deckTitle, ex) {
  const qs = [];
  ex.fill.forEach(q => {
    qs.push({
      id: deckId + '-fill-' + q.num, deck: deckId, deckTitle: deckTitle, type: 'fill', num: q.num,
      text: q.num + '. ' + (q.hint ? '（' + q.hint + '空）' : '') + q.text,
      blanks: q.blanks.map(a => ({ a: a, vs: variantsOf(a) }))
    });
  });
  ex.judge.forEach(q => {
    qs.push({ id: deckId + '-judge-' + q.num, deck: deckId, deckTitle: deckTitle, type: 'judge', num: q.num, text: q.text, val: q.val, note: plain(q.note) });
  });
  ex.term.forEach(q => {
    qs.push({ id: deckId + '-term-' + q.num, deck: deckId, deckTitle: deckTitle, type: 'term', num: q.num, term: q.term, def: plain(q.def) });
  });
  ex.qa.forEach(q => {
    qs.push({ id: deckId + '-qa-' + q.num, deck: deckId, deckTitle: deckTitle, type: 'qa', num: q.num, text: q.text, points: plain(q.points) });
  });
  ex.calc.forEach(q => {
    qs.push({ id: deckId + '-calc-' + q.num, deck: deckId, deckTitle: deckTitle, type: 'calc', num: q.num, text: q.text, steps: plain(q.steps) });
  });
  return qs;
}
const decks = [];
sprintDecks.forEach(e => decks.push({ id: e.id, title: e.title, desc: '考前冲刺', questions: deckQuestions(e.id, e.title, e.exam) }));
if (sampleExam) decks.push({ id: 'sample', title: '示例练习', desc: '分题型精讲配套', questions: deckQuestions('sample', '示例练习', sampleExam) });
if (exam1) decks.push({ id: 'exam1', title: '模拟卷一', desc: '综合', questions: deckQuestions('exam1', '模拟卷一', exam1) });
extraExams.forEach(e => decks.push({ id: e.id, title: e.title, desc: e.desc, questions: deckQuestions(e.id, e.title, e.exam) }));
const totalQ = decks.reduce((s, d) => s + d.questions.length, 0);
const quizJson = JSON.stringify({ decks: decks }).replace(/</g, BS + 'u003c');

/* ---------- 7. 构建校验（空数≠答案数等会在控制台提示） ---------- */
const warns = [];
[{ name: '示例练习', ex: sampleExam }, { name: '模拟卷一', ex: exam1 }]
  .concat(extraExams.map(e => ({ name: e.title, ex: e.exam })))
  .concat(sprintDecks.map(e => ({ name: e.title, ex: e.exam })))
  .forEach(pe => {
    if (!pe.ex) return;
    pe.ex.fill.forEach(q => { if (!q.ok) warns.push(pe.name + ' 填空' + q.num + '：空数' + q.need + ' ≠ 答案数' + q.blanks.length); });
    pe.ex.judge.forEach(q => { if (!q.ok) warns.push(pe.name + ' 判断' + q.num + '：缺答案'); });
    pe.ex.term.forEach(q => { if (!q.ok) warns.push(pe.name + ' 名词' + q.num + '：缺释义'); });
    pe.ex.qa.forEach(q => { if (!q.ok) warns.push(pe.name + ' 问答' + q.num + '：缺要点'); });
    pe.ex.calc.forEach(q => { if (!q.ok) warns.push(pe.name + ' 计算' + q.num + '：缺过程'); });
  });

/* ---------- 8. 页面组装 ---------- */
const CSS = [
  ':root{--bg:#f6f7fb;--card:#fff;--ink:#1f2937;--sub:#6b7280;--acc:#2563eb;--acc2:#eef2ff;--line:#e5e7eb}',
  ':root[data-theme="dark"]{--bg:#0b1220;--card:#121b30;--ink:#dbe4f3;--sub:#8ea2c0;--acc:#5b9dff;--acc2:#16243f;--line:#243252}',
  '*{box-sizing:border-box}',
  'body{margin:0;font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--ink);line-height:1.75;font-size:15px}',
  '.wrap{max-width:960px;margin:0 auto;padding:0 14px 70px}',
  '.hero{padding:30px 16px 8px;text-align:center}',
  '.hero h1{margin:0 0 6px;font-size:26px}',
  '.hero p{margin:4px 0;color:var(--sub)}',
  '.chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:10px 0}',
  '.chip{font-size:13px;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px 12px;color:var(--sub)}',
  '.chip b{color:var(--ink)}',
  '.bar{position:sticky;top:0;z-index:9;background:rgba(255,255,255,.94);backdrop-filter:blur(6px);border-bottom:1px solid var(--line);display:flex;gap:8px;overflow-x:auto;padding:8px 12px}',
  ':root[data-theme="dark"] .bar{background:rgba(11,18,32,.94)}',
  '.bar a{flex:0 0 auto;padding:6px 12px;border-radius:999px;font-size:14px;color:var(--acc);background:var(--acc2);text-decoration:none;white-space:nowrap}',
  '.bar a:hover{background:var(--acc);color:#fff}',
  '.btns{display:flex;gap:10px;justify-content:center;margin:14px 0 4px;flex-wrap:wrap}',
  'button{border:0;background:var(--acc);color:#fff;padding:8px 16px;border-radius:10px;cursor:pointer;font-size:14px}',
  'button.ghost{background:var(--card);color:var(--acc);border:1px solid var(--acc)}',
  'button.ok{background:#16a34a}',
  'button.no{background:#dc2626}',
  '.content h1{font-size:21px;margin:26px 0 8px}',
  '.content h2{margin:30px 0 10px;font-size:21px;border-left:4px solid var(--acc);padding-left:10px}',
  '.content h3{margin:20px 0 8px;font-size:16px}',
  '.content h1,.content h2,.content h3{scroll-margin-top:64px}',
  '.content ul,.content ol{padding-left:22px;margin:8px 0}',
  '.content li{margin:4px 0}',
  '.content p{margin:8px 0}',
  '.content strong{color:#0f172a}',
  ':root[data-theme="dark"] .content strong{color:#e8eefb}',
  '.content table{border-collapse:collapse;width:100%;margin:10px 0;font-size:13.5px}',
  '.content th,.content td{border:1px solid var(--line);padding:6px 9px;text-align:left;vertical-align:top}',
  '.content th{background:var(--acc2)}',
  '.content blockquote{margin:10px 0;padding:10px 14px;background:var(--acc2);border-radius:10px;color:#334155}',
  ':root[data-theme="dark"] .content blockquote{color:#b9c8e4}',
  '.content blockquote p{margin:6px 0}',
  '.content hr{border:0;border-top:1px dashed var(--line);margin:22px 0}',
  'details.answer{margin:12px 0;border:1px dashed #c7d2fe;border-radius:12px;background:#f8faff;padding:10px 14px}',
  ':root[data-theme="dark"] details.answer{background:var(--acc2);border-color:var(--acc)}',
  'details.answer summary{cursor:pointer;color:var(--acc);font-weight:600;user-select:none}',
  'footer{text-align:center;color:var(--sub);font-size:13px;padding:20px 12px 44px}',
  '.qr{margin:10px auto 6px}',
  '.qr img{width:168px;height:168px;border-radius:10px;background:#fff;padding:6px;border:1px solid var(--line)}',
  /* 名词卡片 */
  '.fc-tools{margin:8px 0 12px}',
  '.fc-search{width:100%;max-width:320px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;font-size:14px;background:var(--card);color:var(--ink)}',
  '.fc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:10px}',
  '.fc{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;cursor:pointer;transition:border-color .15s,background .15s}',
  '.fc:hover{border-color:var(--acc)}',
  '.fc.open{background:var(--acc2);border-color:var(--acc)}',
  '.fc-head{display:flex;gap:8px;align-items:baseline}',
  '.fc-num{color:var(--sub);font-size:12px}',
  '.fc-term{font-weight:600}',
  '.fc-def{display:none;margin-top:6px;font-size:13.5px}',
  '.fc.open .fc-def{display:block}',
  '.fc-tip{margin-top:8px;font-size:11px;color:var(--sub)}',
  '.comp-hint{color:var(--sub);font-size:13px}',
  /* 数字挖空 */
  '.cloze{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 12px;margin:8px 0;cursor:pointer;line-height:1.9}',
  '.cloze:hover{border-color:var(--acc)}',
  '.hole{display:inline-block;border-radius:6px;padding:0 6px;margin:0 2px;background:var(--acc2);color:transparent;filter:blur(6px);user-select:none;transition:filter .15s}',
  '.cloze.show .hole{filter:none;color:var(--acc);font-weight:600}',
  '.cloze-tip{float:right;font-size:11px;color:var(--sub)}',
  /* 简答折叠 */
  '.qa-tools{display:flex;gap:8px;margin:8px 0}',
  '.qa-item{border:1px solid var(--line);border-radius:10px;background:var(--card);margin:8px 0;overflow:hidden}',
  '.qa-q{display:flex;width:100%;text-align:left;background:none;color:var(--ink);border:0;padding:10px 12px;font-size:14.5px;font-weight:600;cursor:pointer;gap:8px;align-items:center;border-radius:0}',
  '.qa-num{color:var(--acc);flex:0 0 auto}',
  '.qa-arrow{margin-left:auto;transition:transform .2s;color:var(--sub);font-style:normal}',
  '.qa-item.open .qa-arrow{transform:rotate(180deg)}',
  '.qa-a{display:none;padding:0 14px 12px}',
  '.qa-item.open .qa-a{display:block}',
  '.qa-a p{margin:6px 0}',
  /* 计算器 */
  '.calc-card{border:1px solid var(--line);border-radius:14px;background:var(--card);padding:14px 16px;margin:14px 0}',
  '.calc-card h3{margin:0 0 6px;font-size:16px}',
  '.calc-formula{background:var(--acc2);border-radius:8px;padding:8px 10px;font-size:13.5px;margin:6px 0 10px}',
  '.calc-grid{display:flex;flex-wrap:wrap;gap:10px 18px;margin:8px 0}',
  '.calc-grid label{display:flex;align-items:center;gap:6px;font-size:13.5px}',
  '.calc-grid input{width:92px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;font-size:14px;background:var(--bg);color:var(--ink)}',
  '.calc-steps{margin-top:10px;border-top:1px dashed var(--line);padding-top:10px;font-size:14px}',
  '.calc-steps div{margin:4px 0}',
  '.calc-steps b{color:var(--acc)}',
  /* 刷题 */
  '.quiz-section{margin-top:26px}',
  '.quiz-hint{color:var(--sub);font-size:13.5px}',
  '.quiz-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}',
  '.tchip{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:5px 12px;font-size:13px;cursor:pointer;text-decoration:none;display:inline-block}',
  '.tchip.on{background:var(--acc);border-color:var(--acc);color:#fff}',
  '.quiz-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px;color:var(--sub);margin-bottom:10px}',
  '.pbar{flex:1 1 140px;height:8px;border-radius:999px;background:var(--bg);border:1px solid var(--line);overflow:hidden}',
  '.pbar i{display:block;height:100%;background:var(--acc);width:0}',
  '.qstat b{color:var(--acc)}',
  '.q-card{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:var(--card)}',
  '.q-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;margin-bottom:8px}',
  '.q-tag{background:var(--acc2);color:var(--acc);border-radius:999px;padding:2px 10px}',
  '.q-tag.st-right{background:#e8f7ee;color:#16a34a}',
  '.q-tag.st-wrong{background:#fdeaea;color:#dc2626}',
  ':root[data-theme="dark"] .q-tag.st-right{background:#12321f;color:#4ade80}',
  ':root[data-theme="dark"] .q-tag.st-wrong{background:#3a1414;color:#f87171}',
  '.q-star{margin-left:auto;background:none;border:0;color:var(--sub);font-size:18px;cursor:pointer;padding:0 4px}',
  '.q-star.on{color:#f59e0b}',
  '.q-text{font-size:15px;margin:6px 0 10px;white-space:pre-wrap}',
  '.q-hint{color:var(--sub);font-size:13px}',
  '.fill-in{display:inline-block;border:0;border-bottom:2px solid var(--sub);background:transparent;color:var(--ink);font-size:15px;padding:2px 4px;margin:0 2px;text-align:center;font-family:inherit}',
  '.fill-in.ok{border-color:#16a34a}',
  '.fill-in.bad{border-color:#dc2626}',
  '.fill-keys{margin:8px 0;font-size:13.5px;line-height:2}',
  '.fill-keys span{margin-right:12px}',
  '.fk-ok{color:#16a34a;font-style:normal;font-weight:700}',
  '.fk-bad{color:#dc2626;font-style:normal;font-weight:700}',
  '.fk-ans{color:var(--ink)}',
  '.q-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center}',
  '.q-btns button{padding:7px 14px;font-size:13.5px;border-radius:9px}',
  '.q-note{margin-top:8px;padding:8px 10px;border-radius:8px;font-size:13.5px}',
  '.q-note.good{background:#e8f7ee;color:#14532d}',
  '.q-note.badq{background:#fdeaea;color:#7f1d1d}',
  ':root[data-theme="dark"] .q-note.good{background:#12321f;color:#bbf7d0}',
  ':root[data-theme="dark"] .q-note.badq{background:#3a1414;color:#fecaca}',
  '.q-pts{margin-top:8px;font-size:14px;background:var(--acc2);border-radius:8px;padding:10px 12px;white-space:pre-wrap}',
  '.q-nav{display:flex;gap:8px;margin-top:12px;align-items:center;font-size:13.5px}',
  '.q-nav .spacer{flex:1}',
  '.q-pos{color:var(--sub)}',
  '.q-empty{color:var(--sub)}',
  /* 打印：互动组件展开为静态内容，隐藏应用类元素 */
  '@media print{.bar,.btns,#quizApp,.fc-tools,.qa-tools,.calc-grid,.cloze-tip,.fc-tip{display:none!important}.fc-def{display:block!important}.hole{filter:none!important;color:var(--ink)!important}.qa-a{display:block!important}body{background:#fff}details.answer summary{display:none}}'
].join('');

const repoUrl = 'https://github.com/QingHeng0113/jiaonianji-tuliao-review';
const hasQr = existsSync('qr.png');
const qrHtml = hasQr ? '<div class="qr"><img src="qr.png" alt="二维码"></div><div>手机扫码直接打开本站</div>' : '';

const navArr = [
  ['#nav-sprint', '冲刺'],
  ['#nav-priority', '复习策略'],
  ['#nav-syllabus', '大纲对照'],
  ['#nav-adhesive', '胶黏剂篇'],
  ['#nav-coating', '涂料篇'],
  ['#nav-terms', '名词解释'],
  ['#nav-qa', '简答题'],
  ['#nav-numbers', '数字速记'],
  ['#nav-calc', '计算题'],
  ['#nav-quiz', '互动练习'],
  ['#nav-sample', '示例题'],
  ['#nav-exam', '卷一'],
  ['#exam2', '卷二'],
  ['#exam3', '卷三'],
  ['#exam4', '卷四'],
  ['#nav-extra', '范围外'],
  ['复习提纲.md', '提纲MD']
];
const navLinks = navArr.map(x => '<a href="' + x[0] + '">' + x[1] + '</a>').join('');

const quizShell =
  '<section id="nav-quiz" class="quiz-section content">' +
  '<h2>互动练习 · 刷题模式</h2>' +
  '<p class="quiz-hint">先在下方选题库和题型 → 逐题作答（判断/填空自动判分，名词/问答/计算先自查再对照要点）→ 进度、错题、标记自动保存在本机浏览器。数据来自冲刺专项与押题卷、四套模拟卷 + 示例题库。</p>' +
  '<div id="quizApp"></div>' +
  '</section>';

const html =
  '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>胶黏剂与涂料(第2版)复习站</title><style>' + CSS + '</style></head><body>' +
  '<header class="hero"><h1>《胶黏剂与涂料》第2版 · 复习站</h1><p>顾继友 主编 · 中国林业出版社 2012 · ISBN 978-7-5038-6719-4</p>' +
  '<div class="chips"><span class="chip">考试范围：<b>1、2、3、4、5、6、8、11章 + 13章 + 14.1~14.3、14.5~14.7、14.9</b></span><span class="chip">题型：<b>填空4×5 · 判断10×1 · 名词5×2 · 问答4×10 · 计算2×10</b></span><span class="chip">互动：<b>刷题 ' + totalQ + ' 题 · 冲刺押题 · 计算器 · 名词卡片</b></span></div></header>' +
  '<nav class="bar">' + navLinks + '</nav>' +
  '<div class="wrap"><div class="btns">' +
  '<button data-go="nav-sprint">⚡ 考前冲刺</button>' +
  '<button data-go="nav-quiz">🚀 开始刷题</button>' +
  '<button class="ghost" data-go="calc-uf">🧮 打开计算器</button>' +
  '<button class="ghost" onclick="setAll(true)">全部展开答案</button>' +
  '<button class="ghost" onclick="setAll(false)">全部收起答案</button>' +
  '<button class="ghost" onclick="window.print()">打印 / 存PDF</button>' +
  '<button class="ghost" onclick="toggleTheme()">🌙 深色模式</button>' +
  '</div><div class="content">' + sprintHtml + quizShell + outlineHtml + sampleHtml + extraHtml + '</div></div>' +
  '<footer>' + qrHtml + '<p>本站为个人复习笔记（内容为原创整理，教材版权归出版社所有）· <a href="' + repoUrl + '">GitHub仓库</a> · <a href="复习提纲.md">复习提纲.md</a> · <a href="模拟卷补充.md">模拟卷补充.md</a> · <a href="示例题.md">示例题.md</a> · <a href="冲刺预测.md">冲刺预测.md</a></p></footer>' +
  '<script>window.QUIZ=' + quizJson + ';</script>' +
  '<script>' + appSrc + '</script>' +
  '</body></html>';

writeFileSync('index.html', html);
warns.forEach(w => console.warn('⚠ ' + w));
console.log('index.html written, bytes=' + Buffer.byteLength(html));
console.log('题库：' + decks.map(d => d.title + ' ' + d.questions.length + '题').join(' · ') + '（共 ' + totalQ + ' 题）');
